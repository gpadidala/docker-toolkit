import axios from 'axios';
import type {
  DockerfileResult,
  ComposeResult,
  ArtifactAnalysis,
  DockerImage,
  DockerContainer,
  LintIssue,
  HITLCheckItem,
  HITLApprovalResponse,
  BuildResult,
  OptimizationReport,
} from '@docker-toolkit/types';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 600_000, // 10 min — local CPU inference can be slow
});

// ─── Generate ─────────────────────────────────────────────────────────────────

export async function generateDockerfile(params: {
  input: string;
  context?: Record<string, unknown>;
  optimizationGoal?: string;
}): Promise<DockerfileResult & { lintIssues: LintIssue[]; checksum: string; hitlChecklist: HITLCheckItem[] }> {
  const { data } = await api.post('/generate', params);
  return data.data;
}

export async function generateCompose(description: string): Promise<ComposeResult> {
  const { data } = await api.post('/generate/compose', { description });
  return data.data;
}

export async function optimizeDockerfile(dockerfile: string): Promise<OptimizationReport> {
  const { data } = await api.post('/generate/optimize', { dockerfile });
  return data.data;
}

export async function explainError(error: string, dockerfile: string): Promise<string> {
  const { data } = await api.post('/generate/explain-error', { error, dockerfile });
  return data.data.explanation;
}

export async function explainCommand(command: string): Promise<string> {
  const { data } = await api.post('/generate/explain-command', { command });
  return data.data.explanation;
}

export async function listProviders() {
  const { data } = await api.get('/generate/providers');
  return data.data;
}

export async function getActiveProvider() {
  const { data } = await api.get('/generate/active-provider');
  return data.data;
}

export async function switchProvider(providerId: string) {
  const { data } = await api.post('/generate/switch-provider', { providerId });
  return data.data;
}

export async function testProvider() {
  const { data } = await api.post('/generate/test-provider');
  return data.data;
}

// ─── Artifact ─────────────────────────────────────────────────────────────────

export async function analyzeArtifact(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ analysis: ArtifactAnalysis; filename: string }> {
  const formData = new FormData();
  formData.append('artifact', file);

  const { data } = await api.post('/artifact/analyze', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded * 100) / e.total));
      }
    },
  });
  return data.data;
}

export async function generateFromArtifact(
  analysis: ArtifactAnalysis
): Promise<DockerfileResult & { lintIssues: LintIssue[]; checksum: string; hitlChecklist: HITLCheckItem[] }> {
  const { data } = await api.post('/artifact/generate', { analysis });
  return data.data;
}

// ─── HITL ─────────────────────────────────────────────────────────────────────

export async function approveDockerfile(params: {
  generationId: string;
  checksum: string;
  checklist: HITLCheckItem[];
  userNote?: string;
}): Promise<HITLApprovalResponse> {
  const { data } = await api.post('/hitl/approve', params);
  return data.data;
}

export async function computeChecksum(content: string): Promise<string> {
  const { data } = await api.post('/hitl/checksum', { content });
  return data.data.checksum;
}

// ─── Build ────────────────────────────────────────────────────────────────────

export async function lintDockerfile(dockerfile: string): Promise<LintIssue[]> {
  const { data } = await api.post('/build/lint', { dockerfile });
  return data.data.issues;
}

export async function validateImage(imageTag: string) {
  const { data } = await api.post('/build/validate', { imageTag });
  return data.data;
}

// ─── Images ───────────────────────────────────────────────────────────────────

export async function listImages(): Promise<DockerImage[]> {
  const { data } = await api.get('/images');
  return data.data;
}

export async function inspectImage(id: string) {
  const { data } = await api.get(`/images/${id}/inspect`);
  return data.data;
}

export async function removeImage(id: string, force = false) {
  await api.delete(`/images/${id}`, { params: { force } });
}

export async function pruneImages() {
  const { data } = await api.post('/images/prune');
  return data.data;
}

export async function tagImage(source: string, target: string) {
  await api.post('/images/tag', { source, target });
}

// ─── Containers ───────────────────────────────────────────────────────────────

export async function listContainers(all = false): Promise<DockerContainer[]> {
  const { data } = await api.get('/containers', { params: { all } });
  return data.data;
}

export async function getContainerLogs(id: string, tail = 100): Promise<string> {
  const { data } = await api.get(`/containers/${id}/logs`, { params: { tail } });
  return data.data.logs;
}

export async function stopContainer(id: string) {
  await api.post(`/containers/${id}/stop`);
}

export async function removeContainer(id: string, force = false) {
  await api.delete(`/containers/${id}`, { params: { force } });
}

// ─── System ───────────────────────────────────────────────────────────────────

export async function getSystemInfo() {
  const { data } = await api.get('/system/info');
  return data.data;
}

export async function getDiskUsage() {
  const { data } = await api.get('/system/df');
  return data.data;
}

export default api;
