import { Router, Request, Response } from 'express';
import { dockerService } from '../services/docker.service';
import { logger } from '../logger';

export const imagesRouter: Router = Router();

// GET /api/images
imagesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const images = await dockerService.listImages();
    res.json({ success: true, data: images });
  } catch (err) {
    logger.error('List images error', { error: (err as Error).message });
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// GET /api/images/:id/inspect
imagesRouter.get('/:id/inspect', async (req: Request, res: Response) => {
  try {
    const inspect = await dockerService.inspectImage(req.params.id as string);
    res.json({ success: true, data: inspect });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// DELETE /api/images/:id
imagesRouter.delete('/:id', async (req: Request, res: Response) => {
  const force = req.query.force === 'true';
  try {
    await dockerService.removeImage(req.params.id as string, force);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/images/prune
imagesRouter.post('/prune', async (_req: Request, res: Response) => {
  try {
    const result = await dockerService.pruneImages();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/images/tag
imagesRouter.post('/tag', async (req: Request, res: Response) => {
  const { source, target } = req.body as { source: string; target: string };
  if (!source || !target) {
    res.status(400).json({ success: false, error: 'source and target are required' });
    return;
  }
  try {
    await dockerService.tagImage(source, target);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
