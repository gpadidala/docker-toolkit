import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { dockerService } from '../services/docker.service';
import { hitlService } from '../services/hitl.service';
import { hadolintService } from '../services/hadolint.service';
import { logger } from '../logger';

export const buildRouter: Router = Router();

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractZip(zipPath: string, destDir: string): void {
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(destDir, true);
}

function extractTar(tarPath: string, destDir: string): void {
  execSync(`tar -xf "${tarPath}" -C "${destDir}"`, { timeout: 60_000 });
}

function cloneGitRepo(gitUrl: string, destDir: string): void {
  execSync(`git clone --depth 1 "${gitUrl}" "${destDir}"`, {
    timeout: 120_000,
    stdio: 'pipe',
  });
}

// ─── POST /api/build ──────────────────────────────────────────────────────────
// Accepts multipart/form-data with:
//   dockerfile    (text)  — full Dockerfile content
//   tag           (text)  — image tag e.g. my-app:latest
//   approvalToken (text)  — HITL JWT
//   gitUrl        (text, optional) — git repo URL to clone as build context
//   context       (file, optional) — ZIP or tar.gz of project files
//
// Falls back to JSON body if no multipart (no context, just Dockerfile build).
buildRouter.post('/', upload.single('context'), async (req: Request, res: Response) => {
  // Support both multipart and JSON body
  const dockerfile: string = (req.body.dockerfile ?? '') as string;
  const tag: string = (req.body.tag ?? '') as string;
  const approvalToken: string | undefined = req.body.approvalToken as string | undefined;
  const gitUrl: string | undefined = req.body.gitUrl as string | undefined;
  const buildArgs: Record<string, string> = req.body.buildArgs
    ? (JSON.parse(req.body.buildArgs as string) as Record<string, string>)
    : {};
  const platform: string | undefined = req.body.platform as string | undefined;
  const contextFile = req.file;

  if (!dockerfile || !tag) {
    if (contextFile?.path) fs.unlinkSync(contextFile.path);
    res.status(400).json({ success: false, error: 'dockerfile and tag are required' });
    return;
  }

  // HITL gate
  const checksum = hitlService.computeChecksum(dockerfile);
  if (process.env.HITL_BYPASS !== 'true') {
    if (!approvalToken) {
      if (contextFile?.path) fs.unlinkSync(contextFile.path);
      res.status(403).json({
        success: false,
        error: 'Dockerfile has not been approved for build. Please complete the Human Review step first.',
      });
      return;
    }
    const validation = hitlService.validate(approvalToken, checksum);
    if (!validation.valid) {
      if (contextFile?.path) fs.unlinkSync(contextFile.path);
      res.status(403).json({ success: false, error: validation.error });
      return;
    }
  }

  // Lint gate
  const lintIssues = await hadolintService.lint(dockerfile);
  const errors = lintIssues.filter((i) => i.level === 'error');
  if (errors.length > 0) {
    if (contextFile?.path) fs.unlinkSync(contextFile.path);
    res.status(400).json({
      success: false,
      error: 'Dockerfile has lint errors that must be fixed before building',
      data: { lintIssues: errors },
    });
    return;
  }

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  // Prepare build directory
  const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docker-build-'));

  try {
    // 1. Populate build context from git URL
    if (gitUrl) {
      sendEvent({ type: 'log', content: `Cloning ${gitUrl}...` });
      try {
        cloneGitRepo(gitUrl, buildDir);
        sendEvent({ type: 'log', content: `Cloned successfully` });
      } catch (cloneErr) {
        sendEvent({ type: 'error', error: `Git clone failed: ${(cloneErr as Error).message}` });
        res.end();
        return;
      }
    }

    // 2. Extract uploaded context archive into build dir
    if (contextFile) {
      sendEvent({ type: 'log', content: `Extracting build context (${Math.round(contextFile.size / 1024)} KB)...` });
      try {
        const ext = contextFile.originalname?.toLowerCase() ?? '';
        if (ext.endsWith('.zip')) {
          extractZip(contextFile.path, buildDir);
        } else {
          // tar, tar.gz, tgz, tar.bz2, etc.
          extractTar(contextFile.path, buildDir);
        }
        sendEvent({ type: 'log', content: 'Build context extracted' });
      } catch (extractErr) {
        sendEvent({ type: 'error', error: `Context extraction failed: ${(extractErr as Error).message}` });
        res.end();
        return;
      } finally {
        fs.unlinkSync(contextFile.path);
      }
    }

    // 3. Write / overwrite Dockerfile in build dir
    fs.writeFileSync(path.join(buildDir, 'Dockerfile'), dockerfile);

    sendEvent({ type: 'start', tag, checksum, hasContext: !!(gitUrl || contextFile) });

    const result = await dockerService.buildImage(
      path.join(buildDir, 'Dockerfile'),
      buildDir,
      tag,
      buildArgs,
      platform,
      (line) => sendEvent({ type: 'log', content: line })
    );

    sendEvent({ type: 'complete', success: result.success, result });
  } catch (err) {
    logger.error('Build error', { error: (err as Error).message });
    sendEvent({ type: 'error', error: (err as Error).message });
  } finally {
    try { fs.rmSync(buildDir, { recursive: true, force: true }); } catch { /* ignore */ }
    res.end();
  }
});

// ─── POST /api/build/validate ─────────────────────────────────────────────────
buildRouter.post('/validate', async (req: Request, res: Response) => {
  const { imageTag } = req.body as { imageTag: string };
  if (!imageTag) {
    res.status(400).json({ success: false, error: 'imageTag is required' });
    return;
  }
  const available = await dockerService.isAvailable();
  if (!available) {
    res.status(503).json({ success: false, error: 'Docker daemon not available' });
    return;
  }
  try {
    const images = await dockerService.listImages({ reference: [imageTag] });
    const image = images[0];
    if (!image) {
      res.status(404).json({ success: false, error: `Image ${imageTag} not found` });
      return;
    }
    const inspect = await dockerService.inspectImage(image.id);
    res.json({
      success: true,
      data: {
        imageId: image.id,
        tag: imageTag,
        size: `${Math.round(image.size / 1024 / 1024)}MB`,
        layers: (inspect as { RootFS?: { Layers?: unknown[] } }).RootFS?.Layers?.length ?? 0,
        architecture: (inspect as { Architecture?: string }).Architecture,
        os: (inspect as { Os?: string }).Os,
        created: (inspect as { Created?: string }).Created,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// ─── POST /api/build/lint ─────────────────────────────────────────────────────
buildRouter.post('/lint', async (req: Request, res: Response) => {
  const { dockerfile } = req.body as { dockerfile: string };
  if (!dockerfile) {
    res.status(400).json({ success: false, error: 'dockerfile is required' });
    return;
  }
  try {
    const issues = await hadolintService.lint(dockerfile);
    res.json({ success: true, data: { issues } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
