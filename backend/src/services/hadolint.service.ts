import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { LintIssue } from '@docker-toolkit/types';
import { logger } from '../logger';

interface HadolintResult {
  file: string;
  line: number;
  column: number;
  level: string;
  code: string;
  message: string;
}

export class HadolintService {
  async lint(dockerfileContent: string): Promise<LintIssue[]> {
    // Write to temp file
    const tmpFile = path.join(os.tmpdir(), `Dockerfile-${Date.now()}`);
    fs.writeFileSync(tmpFile, dockerfileContent);

    try {
      const issues = await this.runHadolint(tmpFile);
      return issues;
    } finally {
      try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
    }
  }

  private async runHadolint(filePath: string): Promise<LintIssue[]> {
    return new Promise((resolve) => {
      // Try Docker-based hadolint first, then local binary
      const proc = spawn('docker', [
        'run', '--rm', '-i',
        'hadolint/hadolint:latest',
        'hadolint', '--format', 'json', '-',
      ], { stdio: ['pipe', 'pipe', 'pipe'] });

      let stdout = '';
      let stderr = '';

      const dockerfileContent = fs.readFileSync(filePath, 'utf8');
      proc.stdin.write(dockerfileContent);
      proc.stdin.end();

      proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
      proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });

      proc.on('close', (code) => {
        if (!stdout && code !== 0) {
          // Docker not available or hadolint not found
          logger.debug('hadolint not available, skipping lint', { stderr });
          resolve([]);
          return;
        }

        try {
          const results: HadolintResult[] = JSON.parse(stdout || '[]');
          resolve(
            results.map((r) => ({
              code: r.code,
              level: this.mapLevel(r.level),
              message: r.message,
              line: r.line,
              column: r.column,
            }))
          );
        } catch {
          resolve([]);
        }
      });

      proc.on('error', () => resolve([]));
    });
  }

  private mapLevel(level: string): LintIssue['level'] {
    switch (level.toLowerCase()) {
      case 'error': return 'error';
      case 'warning': return 'warning';
      default: return 'info';
    }
  }
}

export const hadolintService = new HadolintService();
