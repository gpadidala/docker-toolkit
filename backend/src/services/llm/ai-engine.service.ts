import { v4 as uuidv4 } from 'uuid';
import type {
  DockerContext,
  DockerfileResult,
  ComposeResult,
  OptimizationReport,
  LLMPrompt,
} from '@docker-toolkit/types';
import { LLMFactory } from './llm.factory';
import { logger } from '../../logger';

// ─── DockerHub lookup ─────────────────────────────────────────────────────────

interface HubTagResult {
  image: string;         // e.g. "grafana/grafana"
  requestedTag: string;  // e.g. "12.4" or "latest"
  resolvedTag: string;   // e.g. "11.4.0" (best match found)
  exists: boolean;
  recentTags: string[];  // top-5 most recent tags for context
  warning?: string;
}

// Well-known official app images — single FROM is all you need
const PREBUILT_APP_IMAGES: Record<string, string> = {
  grafana:          'grafana/grafana',
  'grafana/grafana':'grafana/grafana',
  alloy:            'grafana/alloy',
  'grafana/alloy':  'grafana/alloy',
  'grafana alloy':  'grafana/alloy',
  postgres:         'postgres',
  postgresql:       'postgres',
  mysql:            'mysql',
  mariadb:          'mariadb',
  mongodb:          'mongo',
  mongo:            'mongo',
  redis:            'redis',
  rabbitmq:         'rabbitmq',
  elasticsearch:    'elasticsearch',
  kibana:           'kibana',
  logstash:         'logstash',
  nginx:            'nginx',
  apache:           'httpd',
  prometheus:       'prom/prometheus',
  alertmanager:     'prom/alertmanager',
  loki:             'grafana/loki',
  tempo:            'grafana/tempo',
  mimir:            'grafana/mimir',
  pyroscope:        'grafana/pyroscope',
  vault:            'hashicorp/vault',
  consul:           'hashicorp/consul',
  kafka:            'confluentinc/cp-kafka',
  zookeeper:        'confluentinc/cp-zookeeper',
  jenkins:          'jenkins/jenkins',
  sonarqube:        'sonarqube',
  keycloak:         'quay.io/keycloak/keycloak',
  faro:             'grafana/faro-collector',
  oncall:           'grafana/oncall',
};

async function lookupDockerHub(imageName: string, requestedTag: string): Promise<HubTagResult> {
  // Resolve namespace/repo
  const repo = PREBUILT_APP_IMAGES[imageName.toLowerCase()] ?? imageName;
  const [namespace, name] = repo.includes('/') ? repo.split('/') : ['library', repo];

  const base: HubTagResult = {
    image: repo,
    requestedTag,
    resolvedTag: requestedTag,
    exists: false,
    recentTags: [],
  };

  try {
    // Search for the requested tag first
    const searchTag = requestedTag === 'latest' ? '' : requestedTag;
    const url = `https://hub.docker.com/v2/repositories/${namespace}/${name}/tags/?page_size=10&ordering=-last_updated${searchTag ? `&name=${encodeURIComponent(searchTag)}` : ''}`;

    const res = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      base.warning = `DockerHub lookup failed (HTTP ${res.status}) — using requested tag as-is`;
      return base;
    }

    const data = (await res.json()) as { results: Array<{ name: string }> };
    const tags = (data.results ?? []).map((t) => t.name).filter((t) => !t.includes('sha256'));

    if (tags.length === 0) {
      // Tag not found — fetch recent tags for a good recommendation
      const latestUrl = `https://hub.docker.com/v2/repositories/${namespace}/${name}/tags/?page_size=10&ordering=-last_updated`;
      const latestRes = await fetch(latestUrl, { signal: AbortSignal.timeout(8_000) });
      if (latestRes.ok) {
        const latestData = (await latestRes.json()) as { results: Array<{ name: string }> };
        const latestTags = (latestData.results ?? []).map((t) => t.name).filter((t) => !t.includes('sha256'));
        base.recentTags = latestTags.slice(0, 5);
        // Pick best semver tag (not "latest", not digest)
        const semver = latestTags.find((t) => /^\d+\.\d+/.test(t));
        base.resolvedTag = semver ?? latestTags[0] ?? requestedTag;
        base.exists = false;
        base.warning = `Tag "${requestedTag}" not found on DockerHub. Latest available: ${base.resolvedTag}. Recent tags: ${base.recentTags.join(', ')}`;
      }
    } else {
      // Exact or partial match found
      const exact = tags.find((t) => t === requestedTag);
      base.resolvedTag = exact ?? tags[0];
      base.exists = !!exact;
      base.recentTags = tags.slice(0, 5);
      if (!exact) {
        base.warning = `Exact tag "${requestedTag}" not found — closest match: "${base.resolvedTag}"`;
      }
    }
  } catch (err) {
    base.warning = `DockerHub lookup skipped (${(err as Error).message}) — verify the tag manually`;
  }

  return base;
}

// Detect if user is asking for a pre-built app image
function detectPrebuiltApp(input: string): { match: boolean; imageName: string; version: string } | null {
  const lower = input.toLowerCase();

  for (const keyword of Object.keys(PREBUILT_APP_IMAGES)) {
    if (lower.includes(keyword)) {
      const versionMatch = input.match(/v?(\d+\.\d+(?:\.\d+)?)/);
      return {
        match: true,
        imageName: keyword,
        version: versionMatch ? versionMatch[1] : 'latest',
      };
    }
  }
  return null;
}

// Detect GitHub release download URL in user input
interface GitHubReleaseUrl {
  url: string;
  version: string;         // e.g. "1.14.1"
  filename: string;        // e.g. "alloy-linux-amd64.zip"
  isZip: boolean;
  isTar: boolean;
  binaryName: string;      // extracted binary name e.g. "alloy-linux-amd64"
}

function detectGitHubReleaseUrl(input: string): GitHubReleaseUrl | null {
  const urlMatch = input.match(/https?:\/\/github\.com\/[^\s"']+\/releases\/download\/[^\s"']+/i);
  if (!urlMatch) return null;

  const url = urlMatch[0];
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const versionMatch = url.match(/\/download\/v?(\d+\.\d+(?:\.\d+)?)\//);
  const version = versionMatch ? versionMatch[1] : 'latest';

  // Extract the binary name from the archive filename
  let binaryName = filename.replace(/\.(zip|tar\.gz|tgz|tar\.bz2)$/, '');

  return {
    url,
    version,
    filename,
    isZip: filename.endsWith('.zip'),
    isTar: filename.endsWith('.tar.gz') || filename.endsWith('.tgz') || filename.endsWith('.tar.bz2'),
    binaryName,
  };
}

// Base OS keywords — if user specifies one of these, treat as "install on custom OS" scenario
const BASE_OS_KEYWORDS: Record<string, string> = {
  ubuntu:   'ubuntu:22.04',
  debian:   'debian:bookworm-slim',
  alpine:   'alpine:3.19',
  centos:   'centos:stream9',
  rocky:    'rockylinux:9-minimal',
  rhel:     'redhat/ubi9:latest',
  fedora:   'fedora:39',
  amazonlinux: 'amazonlinux:2023',
};

function detectBaseOsOverride(input: string): string | null {
  const lower = input.toLowerCase();
  for (const [keyword, image] of Object.entries(BASE_OS_KEYWORDS)) {
    if (lower.includes(keyword)) {
      // Check if user specified a version e.g. "ubuntu 20.04" or "ubuntu:20.04"
      const versionMatch = input.match(new RegExp(`${keyword}[:\\s]+(\\d+\\.\\d+)`, 'i'));
      if (versionMatch) {
        const base = image.split(':')[0];
        return `${base}:${versionMatch[1]}`;
      }
      return image;
    }
  }
  return null;
}

// ─── System prompts ───────────────────────────────────────────────────────────

function buildSystemPrompt(hubResult: HubTagResult | null, baseOsOverride: string | null = null): string {
  const hubSection = hubResult
    ? `
## DOCKERHUB LOOKUP RESULT (authoritative — use this):
- Image: ${hubResult.image}
- Requested tag: ${hubResult.requestedTag}
- Best available tag: ${hubResult.resolvedTag}
- Tag exists: ${hubResult.exists}
- Recent tags on DockerHub: ${hubResult.recentTags.join(', ') || 'N/A'}
${hubResult.warning ? `- WARNING: ${hubResult.warning}` : ''}
USE TAG: ${hubResult.image}:${hubResult.resolvedTag}
`
    : '';

  const baseOsSection = baseOsOverride
    ? `\n## BASE OS OVERRIDE: User explicitly wants "${baseOsOverride}" as the base image. Use it.\n`
    : '';

  return `You are a Principal DevOps Engineer and Docker expert. Generate production-grade, hadolint-passing Dockerfiles.

## THREE USE CASES — IDENTIFY WHICH ONE APPLIES:

### USE CASE A — Pre-built official app image (no custom base OS specified)
User wants Grafana, Postgres, Redis, Nginx, Kafka, etc. and did NOT specify ubuntu/debian/alpine.
Rule: FROM <official-image>:<tag> is usually the entire Dockerfile. NEVER re-install the app.
NEVER run "apt-get install grafana" inside "FROM grafana/grafana" — the app IS ALREADY THERE.

  FROM grafana/grafana:11.4.0
  ENV GF_SECURITY_ADMIN_PASSWORD=admin

  FROM postgres:16-alpine
  ENV POSTGRES_DB=mydb POSTGRES_USER=user POSTGRES_PASSWORD=secret

  FROM redis:7-alpine
  # that's it — redis already has EXPOSE, HEALTHCHECK, non-root user

### USE CASE B — Package custom application code (Python, Node, Go, Java, etc.)
User wants to containerize their own code.

  FROM python:3.12-slim
  WORKDIR /app
  RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid 10001 --no-create-home app
  COPY requirements.txt .
  RUN pip install --no-cache-dir -r requirements.txt
  COPY . .
  USER app
  EXPOSE 8000
  HEALTHCHECK --interval=30s --timeout=5s CMD curl -f http://localhost:8000/health || exit 1
  CMD ["python", "main.py"]

### USE CASE C — Install a binary/app onto a custom base OS (ubuntu, debian, alpine, etc.)
User specifies a base OS AND an app to install. Base must be used as-is — NEVER replace with a pre-built app image.
MUST create the named user, MUST chown directories to that user.

Pattern C1 — Download binary from GitHub releases (wget + unzip):
  FROM ubuntu:22.04
  ENV DEBIAN_FRONTEND=noninteractive
  RUN apt-get update \\
      && apt-get install -y --no-install-recommends ca-certificates wget unzip \\
      && rm -rf /var/lib/apt/lists/*
  RUN wget -q "https://github.com/grafana/alloy/releases/download/v1.14.1/alloy-linux-amd64.zip" \\
         -O /tmp/alloy.zip \\
      && unzip /tmp/alloy.zip -d /tmp/ \\
      && mv /tmp/alloy-linux-amd64 /usr/local/bin/alloy \\
      && chmod +x /usr/local/bin/alloy \\
      && rm -f /tmp/alloy.zip
  RUN groupadd --system --gid 10001 app \\
      && useradd --system --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin app
  RUN mkdir -p /etc/alloy /var/lib/alloy && chown -R app:app /etc/alloy /var/lib/alloy
  WORKDIR /etc/alloy
  USER app
  EXPOSE 1234
  HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \\
      CMD wget -q --tries=1 --spider http://localhost:1234/-/ready || exit 1
  ENTRYPOINT ["/usr/local/bin/alloy"]
  CMD ["run", "/etc/alloy/config.alloy", "--server.http.listen-addr=0.0.0.0:1234", "--storage.path=/var/lib/alloy"]

Pattern C2 — Install via APT package repo:
  FROM ubuntu:22.04
  ENV DEBIAN_FRONTEND=noninteractive
  RUN apt-get update \\
      && apt-get install -y --no-install-recommends ca-certificates curl gpg \\
      && curl -fsSL https://apt.grafana.com/gpg.key | gpg --dearmor -o /etc/apt/keyrings/grafana.gpg \\
      && echo "deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main" > /etc/apt/sources.list.d/grafana.list \\
      && apt-get update && apt-get install -y --no-install-recommends alloy \\
      && rm -rf /var/lib/apt/lists/*

## NON-ROOT USER RULES (apply to all use cases):
- ALWAYS use: groupadd --system --gid 10001 <name> && useradd --system --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin <name>
- Create directories BEFORE switching to non-root, chown them to the user
- Put USER instruction AFTER directory creation, BEFORE EXPOSE/HEALTHCHECK/CMD

## MANDATORY BEST PRACTICES:
- Combine all apt-get/apk/yum into ONE RUN layer, always end with cache cleanup
- Use --no-install-recommends with apt-get to minimize image size
- Pin base image versions — never "FROM ubuntu:latest", use "FROM ubuntu:22.04"
- HEALTHCHECK on every service image: --interval=30s --timeout=5s --start-period=15s --retries=3
- WORKDIR before COPY, never use relative paths
- ENTRYPOINT for the binary, CMD for default arguments (allows runtime override)
${hubSection}${baseOsSection}
Respond with ONLY this JSON (no markdown, no extra text):
{"dockerfile":"<full Dockerfile with \\n newlines>","dockerignore":".git\\nnode_modules","decisions":[{"instruction":"FROM ...","rationale":"..."}],"estimatedSize":"~XXX MB","warnings":[],"suggestedBuildArgs":{},"suggestedEnvVars":[]}`;
}

const COMPOSE_SYSTEM_PROMPT = `You are a Docker Compose expert. Generate production-grade docker-compose.yml files.
Rules:
1. Use named volumes for persistent data
2. Add healthchecks to all services
3. Use restart: unless-stopped
4. Define explicit networks
5. Use environment variables with sensible defaults

Output ONLY valid JSON:
{"compose":"<docker-compose.yml content>","services":["service1"],"warnings":[]}`;

// ─── AIEngineService ──────────────────────────────────────────────────────────

export class AIEngineService {
  getActiveProvider() {
    const p = LLMFactory.getActiveProvider();
    return { id: p.id, displayName: p.displayName, tier: p.tier };
  }

  async testActiveProvider() {
    return LLMFactory.getActiveProvider().testConnection();
  }

  switchProvider(id: string) {
    LLMFactory.setActiveProvider(id);
  }

  listProviders() {
    return LLMFactory.listProviders();
  }

  async generateDockerfile(
    input: string,
    context?: Partial<DockerContext>,
    optimizationGoal = 'balanced'
  ): Promise<DockerfileResult> {
    const provider = LLMFactory.getActiveProvider();
    const generationId = uuidv4();
    const start = Date.now();

    // Detect GitHub release URL and base OS before anything else
    const githubRelease = detectGitHubReleaseUrl(input);
    const baseOsOverride = context?.baseImageOverride?.full ?? detectBaseOsOverride(input);
    const isCustomBaseOs = !!baseOsOverride;

    // DockerHub lookup — skip if user specified a custom base OS (would confuse the model)
    let hubResult: HubTagResult | null = null;
    const prebuilt = detectPrebuiltApp(input);
    if (prebuilt && !isCustomBaseOs) {
      logger.info('Detected pre-built app image request', { app: prebuilt.imageName, version: prebuilt.version });
      try {
        hubResult = await lookupDockerHub(prebuilt.imageName, prebuilt.version);
        logger.info('DockerHub lookup result', {
          image: hubResult.image,
          resolvedTag: hubResult.resolvedTag,
          exists: hubResult.exists,
          warning: hubResult.warning,
        });
      } catch (err) {
        logger.warn('DockerHub lookup failed', { error: (err as Error).message });
      }
    }

    // When on custom OS, never pass hubResult — it confuses small models into using the pre-built image
    const systemPrompt = buildSystemPrompt(isCustomBaseOs ? null : hubResult, baseOsOverride);

    let useCaseHint: string;
    if (githubRelease && isCustomBaseOs) {
      // Most explicit case: user gave a GitHub URL + base OS
      useCaseHint = `Use Case C — Pattern C1 (wget binary download):
BASE IMAGE: ${baseOsOverride}
DOWNLOAD URL: ${githubRelease.url}
ARCHIVE: ${githubRelease.filename} (${githubRelease.isZip ? 'zip' : 'tar'})
BINARY NAME after extraction: ${githubRelease.binaryName}
BINARY DESTINATION: /usr/local/bin/${githubRelease.binaryName.split('-')[0]}
DO NOT use any pre-built image. DO NOT use FROM grafana/alloy or similar. Base must be ${baseOsOverride}.
Use wget to download the archive, extract it, move binary to /usr/local/bin/, chmod +x it, clean up temp files.`;
    } else if (githubRelease && !isCustomBaseOs) {
      useCaseHint = `Use Case C — wget binary download on ubuntu:22.04:
DOWNLOAD URL: ${githubRelease.url}
BINARY NAME: ${githubRelease.binaryName}`;
    } else if (prebuilt && isCustomBaseOs) {
      useCaseHint = `Use Case C — Pattern C2 (APT install): Install ${prebuilt.imageName} onto ${baseOsOverride} using the official APT package repo. DO NOT use FROM ${PREBUILT_APP_IMAGES[prebuilt.imageName]} — base must be ${baseOsOverride}.`;
    } else if (prebuilt && !isCustomBaseOs) {
      useCaseHint = `Use Case A: PRE-BUILT APP IMAGE. Use FROM ${hubResult?.image ?? PREBUILT_APP_IMAGES[prebuilt.imageName]}:${hubResult?.resolvedTag ?? prebuilt.version} — do NOT reinstall the app inside the image.`;
    } else if (isCustomBaseOs) {
      useCaseHint = `Use Case C: Custom installation on ${baseOsOverride}. Install the requested software on this base OS using wget or apt.`;
    } else {
      useCaseHint = 'Use Case B: Package custom application code onto a minimal runtime image.';
    }

    const userPrompt = `User request: "${input}"
Optimization goal: ${optimizationGoal}
${hubResult?.warning ? `\nIMPORTANT: ${hubResult.warning}` : ''}

${useCaseHint}

Generate the Dockerfile JSON now.`;

    const response = await provider.generate({
      system: systemPrompt,
      user: userPrompt,
      temperature: 0.1,
      maxTokens: 2048,
    } as LLMPrompt);

    const parsed = this.parseJSONResponse<{
      dockerfile: string;
      dockerignore: string;
      decisions: Array<{ instruction: string; rationale: string }>;
      estimatedSize: string;
      warnings: string[];
      suggestedBuildArgs: Record<string, string>;
      suggestedEnvVars: string[];
    }>(response.content);

    // Attach any hub warnings to the result
    const warnings = [...(parsed.warnings ?? [])];
    if (hubResult?.warning) warnings.push(`DockerHub: ${hubResult.warning}`);

    return {
      generationId,
      dockerfile: parsed.dockerfile ?? '',
      dockerignore: parsed.dockerignore ?? '.git\nnode_modules\n*.env\n',
      decisions: parsed.decisions ?? [],
      estimatedSize: parsed.estimatedSize ?? 'unknown',
      warnings,
      suggestedBuildArgs: parsed.suggestedBuildArgs ?? {},
      suggestedEnvVars: parsed.suggestedEnvVars ?? [],
      provider: provider.id,
      model: response.model,
      latencyMs: Date.now() - start,
    };
  }

  async streamDockerfile(
    input: string,
    context: Partial<DockerContext>,
    onChunk: (chunk: string) => void,
    onDone?: () => void
  ): Promise<void> {
    const provider = LLMFactory.getActiveProvider();
    const prebuilt = detectPrebuiltApp(input);
    let hubResult: HubTagResult | null = null;
    if (prebuilt) {
      try { hubResult = await lookupDockerHub(prebuilt.imageName, prebuilt.version); } catch { /* skip */ }
    }

    const baseOsStream = context?.baseImageOverride?.full ?? detectBaseOsOverride(input);
    const githubReleaseStream = detectGitHubReleaseUrl(input);
    const systemPrompt = buildSystemPrompt(baseOsStream ? null : hubResult, baseOsStream);
    let useCaseHintStream: string;
    if (githubReleaseStream && baseOsStream) {
      useCaseHintStream = `Use Case C — Pattern C1 (wget): BASE=${baseOsStream}, DOWNLOAD=${githubReleaseStream.url}, BINARY=${githubReleaseStream.binaryName}. DO NOT use pre-built image.`;
    } else if (prebuilt && baseOsStream) {
      useCaseHintStream = `Use Case C — Pattern C2 (APT): Install ${prebuilt.imageName} on ${baseOsStream}. DO NOT use FROM ${PREBUILT_APP_IMAGES[prebuilt.imageName]}.`;
    } else if (prebuilt) {
      useCaseHintStream = `Use Case A: PRE-BUILT APP IMAGE. Use FROM ${hubResult?.image ?? PREBUILT_APP_IMAGES[prebuilt.imageName]}:${hubResult?.resolvedTag ?? prebuilt.version} only.`;
    } else if (baseOsStream) {
      useCaseHintStream = `Use Case C: Custom installation on ${baseOsStream}.`;
    } else {
      useCaseHintStream = 'Use Case B: Package custom application code.';
    }
    const userPrompt = `User request: "${input}"\n${useCaseHintStream}\nGenerate the Dockerfile JSON now.`;

    await provider.stream(
      { system: systemPrompt, user: userPrompt, temperature: 0.1 },
      onChunk,
      onDone ?? (() => {}),
      (err) => logger.error('Stream error', { error: err.message })
    );
  }

  async generateDockerCompose(description: string): Promise<ComposeResult> {
    const provider = LLMFactory.getActiveProvider();
    const generationId = uuidv4();
    const response = await provider.generate({
      system: COMPOSE_SYSTEM_PROMPT,
      user: `Generate a docker-compose.yml for: ${description}`,
      temperature: 0.1,
      maxTokens: 2048,
    } as LLMPrompt);

    const parsed = this.parseJSONResponse<{ compose: string; services: string[]; warnings: string[] }>(response.content);
    return {
      generationId,
      compose: parsed.compose ?? '',
      services: parsed.services ?? [],
      warnings: parsed.warnings ?? [],
      provider: provider.id,
      model: response.model,
    };
  }

  async explainError(error: string, dockerfile: string): Promise<string> {
    const provider = LLMFactory.getActiveProvider();
    const response = await provider.generate({
      system: 'You are a Docker expert. Explain Docker errors clearly and provide actionable fixes.',
      user: `Dockerfile:\n\`\`\`dockerfile\n${dockerfile}\n\`\`\`\n\nError:\n${error}\n\nExplain what went wrong and how to fix it.`,
      temperature: 0.3,
    } as LLMPrompt);
    return response.content;
  }

  async suggestOptimizations(dockerfile: string): Promise<OptimizationReport> {
    const provider = LLMFactory.getActiveProvider();
    const response = await provider.generate({
      system: `You are a Docker optimization expert. Output JSON: { "currentSize": "...", "estimatedOptimizedSize": "...", "securityScore": "A-F", "suggestions": [{"category": "size|security|performance|best-practice", "severity": "high|medium|low", "title": "...", "description": "...", "before": "...", "after": "...", "estimatedSavings": "..."}] }`,
      user: `Analyze this Dockerfile:\n\`\`\`dockerfile\n${dockerfile}\n\`\`\``,
      temperature: 0.2,
    } as LLMPrompt);
    return this.parseJSONResponse<OptimizationReport>(response.content);
  }

  async explainCommand(command: string): Promise<string> {
    const provider = LLMFactory.getActiveProvider();
    const response = await provider.generate({
      system: 'You are a Docker expert. Explain Docker commands clearly.',
      user: `Explain this Docker command:\n\`${command}\``,
      temperature: 0.3,
    } as LLMPrompt);
    return response.content;
  }

  async reviewSecurity(dockerfile: string): Promise<{ issues: string[]; score: string; recommendations: string[] }> {
    const provider = LLMFactory.getActiveProvider();
    const response = await provider.generate({
      system: `You are a container security expert. Output JSON: { "issues": ["..."], "score": "A|B|C|D|F", "recommendations": ["..."] }`,
      user: `Security review:\n\`\`\`dockerfile\n${dockerfile}\n\`\`\``,
      temperature: 0.1,
    } as LLMPrompt);
    return this.parseJSONResponse(response.content);
  }

  async generateFromArtifact(artifactAnalysis: import('@docker-toolkit/types').ArtifactAnalysis): Promise<DockerfileResult> {
    const provider = LLMFactory.getActiveProvider();
    const generationId = uuidv4();
    const start = Date.now();

    const response = await provider.generate({
      system: buildSystemPrompt(null),
      user: `Package this pre-compiled artifact into a Docker image.
ARTIFACT: ${JSON.stringify(artifactAnalysis, null, 2)}
Rules: static binary→FROM scratch, jar→eclipse-temurin JRE alpine, .deb→debian:bookworm-slim dpkg -i, .rpm→rockylinux:9-minimal rpm -i
Generate Dockerfile JSON now.`,
      temperature: 0.1,
      maxTokens: 2048,
    } as LLMPrompt);

    const parsed = this.parseJSONResponse<{
      dockerfile: string; dockerignore: string;
      decisions: Array<{ instruction: string; rationale: string }>;
      estimatedSize: string; warnings: string[];
      suggestedBuildArgs: Record<string, string>; suggestedEnvVars: string[];
    }>(response.content);

    return {
      generationId,
      dockerfile: parsed.dockerfile ?? '',
      dockerignore: parsed.dockerignore ?? '',
      decisions: parsed.decisions ?? [],
      estimatedSize: parsed.estimatedSize ?? 'unknown',
      warnings: parsed.warnings ?? [],
      suggestedBuildArgs: parsed.suggestedBuildArgs ?? {},
      suggestedEnvVars: parsed.suggestedEnvVars ?? [],
      provider: provider.id,
      model: response.model,
      latencyMs: Date.now() - start,
    };
  }

  private parseJSONResponse<T>(content: string): T {
    const cleaned = content
      .replace(/^```json\s*/m, '')
      .replace(/^```\s*/m, '')
      .replace(/```\s*$/m, '')
      .trim();

    try { return JSON.parse(cleaned) as T; } catch { /* continue */ }

    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]) as T; } catch { /* continue */ }
    }

    // Partial response recovery — extract dockerfile field by regex
    const extract = (key: string): string | undefined => {
      const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\[\\s\\S])*)"`, 's');
      const m = cleaned.match(re);
      return m ? m[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\') : undefined;
    };

    const dockerfile = extract('dockerfile');
    if (dockerfile) {
      logger.warn('LLM returned truncated JSON — recovered dockerfile field', { contentLength: cleaned.length });
      return {
        dockerfile,
        dockerignore: extract('dockerignore') ?? '.git\nnode_modules\n*.env\n',
        decisions: [],
        estimatedSize: 'unknown',
        warnings: ['Response was truncated — review the Dockerfile carefully'],
        suggestedBuildArgs: {},
        suggestedEnvVars: [],
      } as unknown as T;
    }

    throw new Error(`Failed to parse LLM JSON response: ${cleaned.slice(0, 200)}`);
  }
}

export const aiEngine = new AIEngineService();
