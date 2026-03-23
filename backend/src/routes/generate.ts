import { Router, Request, Response } from 'express';
import { aiEngine } from '../services/llm/ai-engine.service';
import { hadolintService } from '../services/hadolint.service';
import { hitlService } from '../services/hitl.service';
import { logger } from '../logger';
import type { DockerContext } from '@docker-toolkit/types';

export const generateRouter: Router = Router();

// POST /api/generate — Plain English → Dockerfile
generateRouter.post('/', async (req: Request, res: Response) => {
  const { input, context, optimizationGoal, stream: useStream } = req.body as {
    input: string;
    context?: Partial<DockerContext>;
    optimizationGoal?: string;
    stream?: boolean;
  };

  if (!input?.trim()) {
    res.status(400).json({ success: false, error: 'input is required' });
    return;
  }

  if (useStream) {
    // SSE streaming response
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      await aiEngine.streamDockerfile(
        input,
        context ?? {},
        (chunk) => {
          res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`);
        },
        () => {
          res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
          res.end();
        }
      );
    } catch (err) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: (err as Error).message })}\n\n`);
      res.end();
    }
    return;
  }

  try {
    const result = await aiEngine.generateDockerfile(input, context, optimizationGoal);

    // Run hadolint
    const lintIssues = await hadolintService.lint(result.dockerfile);

    // Compute checksum for HITL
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
    logger.error('Generate error', { error: (err as Error).message });
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/compose — Plain English → Docker Compose
generateRouter.post('/compose', async (req: Request, res: Response) => {
  const { description } = req.body as { description: string };

  if (!description?.trim()) {
    res.status(400).json({ success: false, error: 'description is required' });
    return;
  }

  try {
    const result = await aiEngine.generateDockerCompose(description);
    res.json({ success: true, data: result });
  } catch (err) {
    logger.error('Compose generation error', { error: (err as Error).message });
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/optimize — Analyze Dockerfile for optimizations
generateRouter.post('/optimize', async (req: Request, res: Response) => {
  const { dockerfile } = req.body as { dockerfile: string };

  if (!dockerfile?.trim()) {
    res.status(400).json({ success: false, error: 'dockerfile is required' });
    return;
  }

  try {
    const report = await aiEngine.suggestOptimizations(dockerfile);
    res.json({ success: true, data: report });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/explain-error
generateRouter.post('/explain-error', async (req: Request, res: Response) => {
  const { error, dockerfile } = req.body as { error: string; dockerfile: string };

  try {
    const explanation = await aiEngine.explainError(error, dockerfile);
    res.json({ success: true, data: { explanation } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/explain-command
generateRouter.post('/explain-command', async (req: Request, res: Response) => {
  const { command } = req.body as { command: string };

  try {
    const explanation = await aiEngine.explainCommand(command);
    res.json({ success: true, data: { explanation } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/security-review
generateRouter.post('/security-review', async (req: Request, res: Response) => {
  const { dockerfile } = req.body as { dockerfile: string };

  try {
    const review = await aiEngine.reviewSecurity(dockerfile);
    res.json({ success: true, data: review });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// GET /api/generate/providers
generateRouter.get('/providers', (_req: Request, res: Response) => {
  res.json({ success: true, data: aiEngine.listProviders() });
});

// GET /api/generate/active-provider
generateRouter.get('/active-provider', (_req: Request, res: Response) => {
  res.json({ success: true, data: aiEngine.getActiveProvider() });
});

// POST /api/generate/switch-provider
generateRouter.post('/switch-provider', async (req: Request, res: Response) => {
  const { providerId } = req.body as { providerId: string };
  try {
    aiEngine.switchProvider(providerId);
    const status = await aiEngine.testActiveProvider();
    res.json({ success: true, data: { providerId, status } });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/generate/test-provider
generateRouter.post('/test-provider', async (req: Request, res: Response) => {
  try {
    const status = await aiEngine.testActiveProvider();
    res.json({ success: true, data: status });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
