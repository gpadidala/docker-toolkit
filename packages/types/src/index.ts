// ─── LLM Provider Types ───────────────────────────────────────────────────────

export type LLMTier = 'local' | 'cloud' | 'custom';
export type LLMProviderId =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'bedrock'
  | 'azure-openai'
  | 'groq'
  | 'mistral'
  | 'huggingface'
  | 'custom';

export interface LLMPrompt {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'text' | 'json';
}

export interface LLMResponse {
  content: string;
  model: string;
  provider: LLMProviderId;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  cost?: number;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  contextLength?: number;
  description?: string;
}

export interface ConnectionStatus {
  connected: boolean;
  latencyMs?: number;
  error?: string;
  models?: ModelInfo[];
}

export interface ProviderConfig {
  id: LLMProviderId;
  displayName: string;
  tier: LLMTier;
  enabled: boolean;
  config: Record<string, string>;
  activeModel?: string;
}

// ─── Docker Types ─────────────────────────────────────────────────────────────

export interface DockerImage {
  id: string;
  repoTags: string[];
  repoDigests: string[];
  size: number;
  virtualSize: number;
  created: number;
  labels: Record<string, string>;
  architecture?: string;
  os?: string;
}

export interface DockerContainer {
  id: string;
  names: string[];
  image: string;
  imageId: string;
  command: string;
  created: number;
  status: string;
  state: 'created' | 'restarting' | 'running' | 'removing' | 'paused' | 'exited' | 'dead';
  ports: ContainerPort[];
  labels: Record<string, string>;
  networkSettings?: Record<string, unknown>;
}

export interface ContainerPort {
  IP?: string;
  PrivatePort: number;
  PublicPort?: number;
  Type: string;
}

export interface BuildResult {
  success: boolean;
  imageId?: string;
  imageTag?: string;
  duration: number;
  logs: string[];
  error?: string;
  size?: number;
  layers?: number;
}

export interface PushResult {
  success: boolean;
  registry: string;
  tag: string;
  digest?: string;
  duration: number;
  error?: string;
}

// ─── Dockerfile Generation Types ─────────────────────────────────────────────

export type AppType = 'api' | 'web' | 'worker' | 'cli' | 'ml' | 'database' | 'proxy' | 'scheduler';
export type TargetPlatform = 'linux/amd64' | 'linux/arm64' | 'linux/arm/v7' | 'multi';
export type TargetEnvironment = 'development' | 'staging' | 'production';
export type OptimizationGoal = 'size' | 'security' | 'speed' | 'balanced';

export interface DockerContext {
  runtime: { language: string; version: string; framework?: string };
  appType: AppType;
  ports: number[];
  packageManager: string;
  buildTool?: string;
  envVars: string[];
  systemDeps: string[];
  platform: TargetPlatform;
  hasCompileStep: boolean;
  requiresGPU: boolean;
  storageNeeds: { type: 'volume' | 'tmpfs' | 'bind'; paths: string[] }[];
  specialRequirements: string[];
  targetEnvironment: TargetEnvironment;
  baseImageOverride?: {
    image: string;
    tag: string;
    full: string;
    isCustomRegistry: boolean;
    userConfirmed: boolean;
  };
}

export interface DockerfileDecision {
  instruction: string;
  rationale: string;
}

export interface DockerfileResult {
  generationId: string;
  dockerfile: string;
  dockerignore: string;
  decisions: DockerfileDecision[];
  estimatedSize: string;
  warnings: string[];
  suggestedBuildArgs: Record<string, string>;
  suggestedEnvVars: string[];
  provider: string;
  model: string;
  latencyMs: number;
}

export interface ComposeResult {
  generationId: string;
  compose: string;
  services: string[];
  warnings: string[];
  provider: string;
  model: string;
}

// ─── HITL (Human-in-the-Loop) Types ──────────────────────────────────────────

export type HITLState = 'PENDING_REVIEW' | 'APPROVED' | 'BUILD_COMPLETE' | 'PUSH_READY';

export interface HITLCheckItem {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  required: boolean;
}

export interface HITLChecklist {
  items: HITLCheckItem[];
  allChecked: boolean;
  approvedAt?: string;
  approvedBy?: string;
  checksum: string;
}

export interface HITLApprovalRequest {
  generationId: string;
  checksum: string;
  checklist: HITLCheckItem[];
  userNote?: string;
}

export interface HITLApprovalResponse {
  approved: boolean;
  approvalToken: string;
}

// ─── Artifact Analysis Types ──────────────────────────────────────────────────

export type ArtifactType =
  | 'zip'
  | 'tar'
  | 'tar.gz'
  | 'tar.bz2'
  | 'tar.xz'
  | 'binary'
  | 'jar'
  | 'war'
  | 'deb'
  | 'rpm'
  | 'appimage'
  | 'whl'
  | 'gem'
  | 'nupkg'
  | 'unknown';

export type TargetOS = 'linux' | 'windows' | 'macos' | 'unknown';
export type TargetArch = 'amd64' | 'arm64' | 'arm/v7' | 'x86' | 'unknown';

export interface ArtifactAnalysis {
  artifactType: ArtifactType;
  detectedLanguage: string;
  detectedFramework: string | null;
  targetOS: TargetOS;
  targetArch: TargetArch;
  entrypoint: string | null;
  exposedPorts: number[];
  detectedDependencies: string[];
  configFiles: string[];
  hasStartScript: boolean;
  frameworkSignals: string[];
  runtimeRequired: string | null;
  staticBinary: boolean;
  elfDetails?: { interpreter: string; linkedLibs: string[] };
  fileCount?: number;
  originalName: string;
  sizeBytes: number;
}

// ─── Registry Types ───────────────────────────────────────────────────────────

export type RegistryType =
  | 'dockerhub'
  | 'azure-acr'
  | 'aws-ecr'
  | 'gcp-gar'
  | 'jfrog'
  | 'ghcr'
  | 'harbor'
  | 'custom';

export interface RegistryConfig {
  id: string;
  type: RegistryType;
  displayName: string;
  credentials: Record<string, string>;
  isDefault: boolean;
  createdAt: string;
}

export interface AuthToken {
  token: string;
  expiresAt?: number;
  registry: string;
}

export interface PushEvent {
  type: 'progress' | 'complete' | 'error';
  layer?: string;
  status?: string;
  progressDetail?: { current: number; total: number };
  error?: string;
}

// ─── Validation Types ─────────────────────────────────────────────────────────

export interface LintIssue {
  code: string;
  level: 'error' | 'warning' | 'info';
  message: string;
  line?: number;
  column?: number;
}

export interface SecurityVulnerability {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  title: string;
  description: string;
  packageName: string;
  installedVersion: string;
  fixedVersion?: string;
}

export interface ValidationReport {
  imageId: string;
  tag: string;
  timestamp: string;
  lintIssues: LintIssue[];
  securityScan: {
    tool: 'trivy';
    vulnerabilities: {
      critical: number;
      high: number;
      medium: number;
      low: number;
      unknown: number;
    };
    passed: boolean;
    details: SecurityVulnerability[];
  };
  sbom?: {
    generated: boolean;
    format: 'cyclonedx' | 'spdx';
    location: string;
  };
  signed: boolean;
  imageSize: string;
  layerCount: number;
  overallPassed: boolean;
}

// ─── Optimization Types ───────────────────────────────────────────────────────

export interface OptimizationSuggestion {
  category: 'size' | 'security' | 'performance' | 'best-practice';
  severity: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  before?: string;
  after?: string;
  estimatedSavings?: string;
}

export interface OptimizationReport {
  currentSize: string;
  estimatedOptimizedSize: string;
  suggestions: OptimizationSuggestion[];
  securityScore: 'A' | 'B' | 'C' | 'D' | 'F';
}

// ─── API Response Types ───────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── Benchmark Types ──────────────────────────────────────────────────────────

export interface BenchmarkResult {
  providerId: string;
  model: string;
  ttft: number;
  totalTime: number;
  tokensPerSecond: number;
  qualityScore: number;
  cost?: number;
  hadolintPassed: boolean;
  hasMultiStage: boolean;
  hasNonRoot: boolean;
  hasHealthcheck: boolean;
}

export interface BenchmarkReport {
  timestamp: string;
  results: BenchmarkResult[];
  winner: string;
}
