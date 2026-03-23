import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { artifactService } from '../services/artifact.service';
import { aiEngine } from '../services/llm/ai-engine.service';
import { hadolintService } from '../services/hadolint.service';
import { hitlService } from '../services/hitl.service';
import { config } from '../config';
import { logger } from '../logger';

// Ensure upload dir exists
fs.mkdirSync(config.upload.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: config.upload.uploadDir,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `artifact-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxFileSizeMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      '.zip', '.tar', '.gz', '.tgz', '.bz2', '.xz',
      '.jar', '.war', '.deb', '.rpm', '.appimage',
      '.whl', '.gem', '.nupkg',
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    // Allow binaries (no extension) and archives
    if (allowed.includes(ext) || !ext) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${ext}`));
    }
  },
});

export const artifactRouter: Router = Router();

// POST /api/artifact/analyze — Upload and analyze artifact
artifactRouter.post('/analyze', upload.single('artifact'), async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'No file uploaded' });
    return;
  }

  try {
    logger.info('Analyzing artifact', {
      filename: req.file.originalname,
      size: req.file.size,
    });

    const analysis = await artifactService.analyze(req.file.path, req.file.originalname);

    res.json({
      success: true,
      data: {
        analysis,
        uploadPath: req.file.path,
        filename: req.file.filename,
      },
    });
  } catch (err) {
    logger.error('Artifact analysis error', { error: (err as Error).message });
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/artifact/generate — Generate Dockerfile from analyzed artifact
artifactRouter.post('/generate', async (req: Request, res: Response) => {
  const { analysis } = req.body as { analysis: import('@docker-toolkit/types').ArtifactAnalysis };

  if (!analysis) {
    res.status(400).json({ success: false, error: 'analysis is required' });
    return;
  }

  try {
    const result = await aiEngine.generateFromArtifact(analysis);
    const lintIssues = await hadolintService.lint(result.dockerfile);
    const checksum = hitlService.computeChecksum(result.dockerfile);

    res.json({
      success: true,
      data: {
        ...result,
        lintIssues,
        checksum,
        hitlChecklist: hitlService.getDefaultChecklist(),
      },
    });
  } catch (err) {
    logger.error('Artifact Dockerfile generation error', { error: (err as Error).message });
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// DELETE /api/artifact/:filename — Clean up uploaded file
artifactRouter.delete('/:filename', (req: Request, res: Response) => {
  const filename = req.params.filename as string;
  // Sanitize to prevent path traversal
  const safeName = path.basename(filename);
  const filePath = path.join(config.upload.uploadDir, safeName);

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
