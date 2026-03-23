# Docker Toolkit — AI-Powered Container Workbench

An enterprise-grade, full-stack Docker management platform. Describe your application in plain English and get a production-grade Dockerfile in seconds — then review, build, and push it, all from one UI.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [LLM Provider Setup](#llm-provider-setup)
- [Configuration Reference](#configuration-reference)
- [API Reference](#api-reference)
- [Development](#development)
- [Project Structure](#project-structure)

---

## Features

| Feature | Details |
|---|---|
| **AI Dockerfile Generation** | Plain English → production-grade Dockerfile via 9 LLM providers |
| **DockerHub Live Lookup** | Validates base image tags against DockerHub before generating — no hallucinated versions |
| **Smart Use-Case Detection** | Knows when to use `FROM grafana/grafana` vs packaging your own code |
| **Artifact → Dockerfile** | Upload a JAR / binary / .deb / .rpm / .zip — auto-analyzed and containerized |
| **Human-in-the-Loop (HITL)** | Mandatory review checklist + JWT approval token before any build runs |
| **Build Context Support** | Upload a ZIP archive or provide a Git URL as the build context |
| **Real-time Build Terminal** | Streaming build logs via SSE in an xterm.js terminal |
| **Hadolint Integration** | Lint errors shown inline in the Monaco editor before building |
| **Docker Compose Generator** | Generate multi-service `docker-compose.yml` from a plain English description |
| **Container Management** | List, start, stop, and remove containers from the UI |
| **Image Management** | List, inspect, tag, prune, and push images to any registry |
| **AI Command Explainer** | Paste any Docker command and get a plain-English explanation |
| **9 LLM Providers** | OpenAI, Claude, Gemini, Ollama, Groq, Mistral, Bedrock, Azure OpenAI, HuggingFace |
| **Fully Offline Mode** | Run with Ollama — no API key, no internet required |

---

## Architecture

```
Browser
  │
  ▼
Nginx :80
  ├── /          → React Frontend  (Vite 5 + Tailwind + shadcn/ui)
  └── /api/*     → Express Backend (Node 20 + TypeScript)
                      ├── LLM Engine
                      │     ├── DockerHub API  (live tag validation)
                      │     └── AI generation  (9 pluggable providers)
                      ├── Docker Daemon  (/var/run/docker.sock)
                      │     ├── Build images  (with context ZIP / Git)
                      │     ├── Manage containers
                      │     └── Push to registry
                      ├── Hadolint       (lint via Docker)
                      ├── HITL Service   (JWT approval gate)
                      └── Redis 7        (job queue + cache)
```

### Tech Stack

**Backend** — Node.js 20 · Express · TypeScript strict · Dockerode · Redis · JWT · Multer · AdmZip

**Frontend** — React 18 · Vite 5 · Tailwind CSS 3 · shadcn/ui · Monaco Editor · xterm.js · Zustand · TanStack Query v5

**Infrastructure** — Docker Compose · Nginx · pnpm workspaces monorepo

---

## Quick Start

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 4.x+ (or Docker Engine + Compose v2)
- Git

> For local development only: pnpm v9+

### 1. Clone and configure

```bash
git clone <repo-url>
cd docker-toolkit
make setup           # copies .env.example → .env
```

Open `.env` and set at minimum:

```bash
JWT_SECRET=your-secret-minimum-32-characters-long
DEFAULT_LLM_PROVIDER=ollama        # change to openai, anthropic, etc. if preferred
```

### 2a. Start with local AI (Ollama — no API key needed)

```bash
make up-slm                                # starts full stack + Ollama container
make pull-model MODEL=qwen2.5-coder:3b     # download a model (~1.9 GB)
```

Open **http://localhost**

> First generation takes 2–5 minutes on CPU. Subsequent ones are faster once the model is warm.

### 2b. Start with a cloud LLM

Add your API key to `.env`, then:

```bash
# Example: OpenAI
DEFAULT_LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...

make up
```

Open **http://localhost**

---

## LLM Provider Setup

Set `DEFAULT_LLM_PROVIDER` in `.env` and add the corresponding key(s):

| Provider | Value | Required vars | Best model |
|---|---|---|---|
| **Ollama (local)** | `ollama` | `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | `qwen2.5-coder:7b` |
| **OpenAI** | `openai` | `OPENAI_API_KEY` | `gpt-4o` |
| **Anthropic Claude** | `anthropic` | `ANTHROPIC_API_KEY` | `claude-sonnet-4-6` |
| **Google Gemini** | `gemini` | `GEMINI_API_KEY` | `gemini-1.5-flash` |
| **Groq** | `groq` | `GROQ_API_KEY` | `llama-3.1-70b-versatile` |
| **Mistral AI** | `mistral` | `MISTRAL_API_KEY` | `codestral-latest` |
| **AWS Bedrock** | `bedrock` | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | `anthropic.claude-3-5-sonnet` |
| **Azure OpenAI** | `azure-openai` | `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY` | your deployment |
| **HuggingFace** | `huggingface` | `HUGGINGFACE_API_KEY` | `Qwen/Qwen2.5-Coder-32B-Instruct` |

You can also switch providers at runtime from **Settings → AI Engine** in the UI without restarting.

### Recommended Ollama Models

```bash
make pull-model MODEL=qwen2.5-coder:3b      # 1.9 GB — fast, good for most tasks
make pull-model MODEL=qwen2.5-coder:7b      # 4.7 GB — recommended balance
make pull-model MODEL=codellama:13b-instruct # 7.4 GB — best quality, needs 8 GB RAM
```

---

## Configuration Reference

All settings are environment variables in `.env`:

```bash
# ─── Application ──────────────────────────────────────────────────────────────
NODE_ENV=production
PORT=8080
JWT_SECRET=                    # REQUIRED — min 32 chars
ENCRYPTION_KEY=                # REQUIRED — min 32 chars
HITL_BYPASS=false              # true skips HITL gate (dev/CI only)

# ─── LLM ──────────────────────────────────────────────────────────────────────
DEFAULT_LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=qwen2.5-coder:3b
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-4-6
GEMINI_API_KEY=
GEMINI_MODEL=gemini-1.5-flash
GROQ_API_KEY=
GROQ_MODEL=llama-3.1-70b-versatile
MISTRAL_API_KEY=
MISTRAL_MODEL=codestral-latest
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=us-east-1
BEDROCK_MODEL=anthropic.claude-3-5-sonnet-20241022-v2:0
AZURE_OPENAI_ENDPOINT=
AZURE_OPENAI_API_KEY=
AZURE_OPENAI_DEPLOYMENT=
AZURE_OPENAI_API_VERSION=2024-02-01
HUGGINGFACE_API_KEY=
HUGGINGFACE_MODEL=Qwen/Qwen2.5-Coder-32B-Instruct

# ─── Redis ────────────────────────────────────────────────────────────────────
REDIS_URL=redis://localhost:6379/0

# ─── CORS ─────────────────────────────────────────────────────────────────────
CORS_ORIGINS=http://localhost:3000,http://localhost:80

# ─── Upload ───────────────────────────────────────────────────────────────────
MAX_UPLOAD_SIZE_MB=500
UPLOAD_DIR=/tmp/docker-toolkit-uploads
BUILD_CACHE_DIR=/tmp/docker-toolkit-cache
```

---

## API Reference

Base URL: `http://localhost/api`

### Generate

| Method | Path | Body | Response |
|---|---|---|---|
| `POST` | `/generate` | `{ input, context?, optimizationGoal? }` | `DockerfileResult` + lint + checksum + HITL checklist |
| `POST` | `/generate/compose` | `{ description }` | `ComposeResult` |
| `POST` | `/generate/optimize` | `{ dockerfile }` | `OptimizationReport` |
| `POST` | `/generate/explain-error` | `{ error, dockerfile }` | `{ explanation }` |
| `POST` | `/generate/explain-command` | `{ command }` | `{ explanation }` |
| `GET` | `/generate/providers` | — | `Provider[]` |
| `GET` | `/generate/active-provider` | — | `Provider` |
| `POST` | `/generate/switch-provider` | `{ providerId }` | `{ success }` |
| `POST` | `/generate/test-provider` | — | `ConnectionStatus` |

### Build

| Method | Path | Body | Response |
|---|---|---|---|
| `POST` | `/build` | `multipart/form-data`: `dockerfile`, `tag`, `approvalToken`, `context?` (file), `gitUrl?` | SSE stream |
| `POST` | `/build/lint` | `{ dockerfile }` | `{ issues: LintIssue[] }` |
| `POST` | `/build/validate` | `{ imageTag }` | image metadata |

The `/build` endpoint streams Server-Sent Events:
```
data: {"type":"start",  "tag":"my-app:1.0"}
data: {"type":"log",    "content":"Step 1/5 : FROM python:3.12-slim"}
data: {"type":"log",    "content":"---> a1b2c3d4e5f6"}
data: {"type":"complete","success":true,"result":{...}}
data: {"type":"error",  "error":"..."}
```

### HITL

| Method | Path | Body | Response |
|---|---|---|---|
| `POST` | `/hitl/approve` | `{ generationId, checksum, checklist, userNote? }` | `{ approvalToken }` |
| `POST` | `/hitl/checksum` | `{ content }` | `{ checksum }` |
| `GET` | `/hitl/checklist` | — | `HITLCheckItem[]` |
| `GET` | `/hitl/audit` | — | `AuditEntry[]` |

### Images

| Method | Path | Description |
|---|---|---|
| `GET` | `/images` | List all local Docker images |
| `GET` | `/images/:id/inspect` | Inspect image details |
| `DELETE` | `/images/:id?force=true` | Remove image |
| `POST` | `/images/tag` | `{ source, target }` — tag an image |
| `POST` | `/images/prune` | Remove dangling images |

### Containers

| Method | Path | Description |
|---|---|---|
| `GET` | `/containers?all=true` | List containers |
| `GET` | `/containers/:id/logs?tail=100` | Get container logs |
| `POST` | `/containers/:id/stop` | Stop container |
| `DELETE` | `/containers/:id?force=true` | Remove container |

### Artifact

| Method | Path | Description |
|---|---|---|
| `POST` | `/artifact/analyze` | `multipart/form-data` — upload file, returns `ArtifactAnalysis` |
| `POST` | `/artifact/generate` | `{ analysis }` — generate Dockerfile from analysis |

### System

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | `{ status, db, redis }` liveness probe |
| `GET` | `/system/info` | Docker daemon + host info |
| `GET` | `/system/df` | Disk usage (images, containers, volumes) |

---

## Development

### Start dev stack with hot reload

```bash
make dev             # backend tsx watch + frontend Vite HMR
make dev-slm         # same + Ollama
```

Backend reloads on every `.ts` save. Frontend has Vite HMR — UI updates instantly.

### Useful commands

```bash
make logs             # tail all service logs
make logs-backend     # backend only
make shell-backend    # bash shell in running backend container
make lint             # ESLint across all packages
make typecheck        # TypeScript strict check
make clean            # remove all containers + volumes (destructive)
```

### Add a new LLM provider

1. Create `backend/src/services/llm/providers/myprovider.provider.ts`
2. Extend `BaseProvider`, implement `generate()`, `stream()`, `testConnection()`
3. Register it in `backend/src/services/llm/llm.factory.ts`
4. Add env vars to `.env.example` and `backend/src/config.ts`

---

## Project Structure

```
docker-toolkit/
├── backend/
│   └── src/
│       ├── routes/           REST API (7 modules — generate, build, hitl, images, containers, artifact, system)
│       ├── services/
│       │   ├── llm/          AI engine + 4 provider implementations + DockerHub lookup
│       │   ├── docker.service.ts       Dockerode wrapper
│       │   ├── hadolint.service.ts     Dockerfile linter
│       │   └── hitl.service.ts         JWT-based approval gate
│       └── config.ts         All environment variable bindings
│
├── frontend/
│   └── src/
│       ├── pages/            9 pages: Dashboard · Generate · Build · Images · Containers · Compose · Push · Commands · Settings
│       ├── components/       Monaco editor · xterm terminal · HITL review panel · artifact uploader
│       ├── store/            Zustand: docker.store · ui.store
│       └── lib/api.ts        Axios API client (600s timeout for LLM calls)
│
├── packages/types/           Shared TypeScript interfaces (monorepo)
├── nginx/nginx.conf          Reverse proxy — 600s timeout on /api/generate
├── docker-compose.yml        Production: nginx · frontend · backend · redis · ollama (optional)
├── docker-compose.dev.yml    Development: hot-reload volumes
├── Makefile                  All developer commands
└── .env.example              Every env var documented with defaults
```
