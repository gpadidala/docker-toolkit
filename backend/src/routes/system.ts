import { Router, Request, Response } from 'express';
import { dockerService } from '../services/docker.service';

export const systemRouter: Router = Router();

systemRouter.get('/info', async (_req: Request, res: Response) => {
  try {
    const [info, version] = await Promise.all([
      dockerService.getSystemInfo(),
      dockerService.getDockerVersion(),
    ]);
    res.json({ success: true, data: { info, version } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

systemRouter.get('/df', async (_req: Request, res: Response) => {
  try {
    const usage = await dockerService.getDiskUsage();
    res.json({ success: true, data: usage });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});
