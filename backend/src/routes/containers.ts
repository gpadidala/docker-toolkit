import { Router, Request, Response } from 'express';
import { dockerService } from '../services/docker.service';

export const containersRouter: Router = Router();

containersRouter.get('/', async (req: Request, res: Response) => {
  const all = req.query.all === 'true';
  try {
    const containers = await dockerService.listContainers(all);
    res.json({ success: true, data: containers });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

containersRouter.get('/:id/logs', async (req: Request, res: Response) => {
  const tail = parseInt(req.query.tail as string || '100', 10);
  try {
    const logs = await dockerService.getContainerLogs(req.params.id as string, tail);
    res.json({ success: true, data: { logs } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

containersRouter.post('/:id/stop', async (req: Request, res: Response) => {
  try {
    await dockerService.stopContainer(req.params.id as string);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

containersRouter.delete('/:id', async (req: Request, res: Response) => {
  const force = req.query.force === 'true';
  try {
    await dockerService.removeContainer(req.params.id as string, force);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
