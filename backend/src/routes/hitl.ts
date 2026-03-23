import { Router, Request, Response } from 'express';
import { hitlService } from '../services/hitl.service';
import type { HITLCheckItem } from '@docker-toolkit/types';

export const hitlRouter: Router = Router();

// POST /api/hitl/approve
hitlRouter.post('/approve', (req: Request, res: Response) => {
  const { generationId, checksum, checklist, userNote, approvedBy } = req.body as {
    generationId: string;
    checksum: string;
    checklist: HITLCheckItem[];
    userNote?: string;
    approvedBy?: string;
  };

  if (!generationId || !checksum || !checklist) {
    res.status(400).json({ success: false, error: 'generationId, checksum, and checklist are required' });
    return;
  }

  try {
    const result = hitlService.approve(generationId, checksum, checklist, userNote, approvedBy);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

// GET /api/hitl/checklist — Get default checklist
hitlRouter.get('/checklist', (_req: Request, res: Response) => {
  res.json({ success: true, data: hitlService.getDefaultChecklist() });
});

// GET /api/hitl/audit — Audit log
hitlRouter.get('/audit', (_req: Request, res: Response) => {
  res.json({ success: true, data: hitlService.getAuditLog() });
});

// POST /api/hitl/checksum — Compute checksum for content
hitlRouter.post('/checksum', (req: Request, res: Response) => {
  const { content } = req.body as { content: string };
  if (!content) {
    res.status(400).json({ success: false, error: 'content is required' });
    return;
  }
  const checksum = hitlService.computeChecksum(content);
  res.json({ success: true, data: { checksum } });
});
