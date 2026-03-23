import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import type { HITLCheckItem, HITLApprovalResponse } from '@docker-toolkit/types';

export interface AuditEntry {
  generationId: string;
  checksum: string;
  approvedAt: string;
  approvedBy: string;
  checklist: HITLCheckItem[];
  userNote?: string;
  provider?: string;
  bypassMode: boolean;
}

class HITLService {
  private auditLog: AuditEntry[] = [];

  computeChecksum(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  approve(
    generationId: string,
    checksum: string,
    checklist: HITLCheckItem[],
    userNote?: string,
    approvedBy = 'anonymous'
  ): HITLApprovalResponse {
    // Validate all required items are checked
    const missingRequired = checklist.filter((item) => item.required && !item.checked);
    if (missingRequired.length > 0) {
      throw new Error(
        `Required checklist items not checked: ${missingRequired.map((i) => i.id).join(', ')}`
      );
    }

    const entry: AuditEntry = {
      generationId,
      checksum,
      approvedAt: new Date().toISOString(),
      approvedBy,
      checklist,
      userNote,
      bypassMode: false,
    };
    this.auditLog.push(entry);

    const token = jwt.sign(
      { generationId, checksum, type: 'hitl-approval' },
      config.security.jwtSecret,
      { expiresIn: '15m' }
    );

    return { approved: true, approvalToken: token };
  }

  validate(token: string, currentChecksum: string): { valid: boolean; error?: string } {
    // Check if bypass is enabled
    if (process.env.HITL_BYPASS === 'true') {
      return { valid: true };
    }

    try {
      const decoded = jwt.verify(token, config.security.jwtSecret) as {
        checksum: string;
        generationId: string;
      };

      if (decoded.checksum !== currentChecksum) {
        return {
          valid: false,
          error: 'Dockerfile has been modified after approval. Please re-approve.',
        };
      }

      return { valid: true };
    } catch (err) {
      return {
        valid: false,
        error: 'Approval token is invalid or expired. Please complete Human Review again.',
      };
    }
  }

  approveBypass(generationId: string, checksum: string): HITLApprovalResponse {
    const entry: AuditEntry = {
      generationId,
      checksum,
      approvedAt: new Date().toISOString(),
      approvedBy: 'auto-bypass',
      checklist: [],
      bypassMode: true,
    };
    this.auditLog.push(entry);

    const token = jwt.sign(
      { generationId, checksum, type: 'hitl-approval', bypass: true },
      config.security.jwtSecret,
      { expiresIn: '1h' }
    );

    return { approved: true, approvalToken: token };
  }

  getAuditLog(): AuditEntry[] {
    return [...this.auditLog];
  }

  getDefaultChecklist(): HITLCheckItem[] {
    return [
      {
        id: 'base-image',
        label: 'Base image is correct and trusted',
        description: 'Verify the FROM image is the one you intended. Check the tag is pinned.',
        checked: false,
        required: true,
      },
      {
        id: 'no-secrets',
        label: 'No secrets or credentials in the Dockerfile',
        description: 'Ensure no passwords, API keys, or tokens are hardcoded in ENV or RUN instructions.',
        checked: false,
        required: true,
      },
      {
        id: 'ports-correct',
        label: 'EXPOSE port(s) match my application',
        description: 'Confirm the exposed ports are what your app actually listens on.',
        checked: false,
        required: true,
      },
      {
        id: 'entrypoint-correct',
        label: 'CMD / ENTRYPOINT is the correct start command',
        description: 'Verify the startup command is right for your application.',
        checked: false,
        required: true,
      },
      {
        id: 'non-root',
        label: 'Application runs as a non-root user',
        description: 'A USER instruction should switch away from root before CMD/ENTRYPOINT.',
        checked: false,
        required: true,
      },
      {
        id: 'build-args',
        label: 'All required build ARGs are noted',
        description: 'If the Dockerfile uses ARG instructions, confirm you have those values ready.',
        checked: false,
        required: false,
      },
      {
        id: 'reviewed-all',
        label: 'I have read through the entire Dockerfile',
        description: 'Scroll through all instructions — no surprises.',
        checked: false,
        required: true,
      },
    ];
  }
}

export const hitlService = new HITLService();
