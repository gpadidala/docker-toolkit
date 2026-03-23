# Docker Toolkit — User Guide

This guide walks you through every feature of Docker Toolkit as an end user. No Docker expertise required to get started.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Dashboard](#2-dashboard)
3. [Generate a Dockerfile](#3-generate-a-dockerfile)
4. [Human Review (HITL)](#4-human-review-hitl)
5. [Build Your Image](#5-build-your-image)
6. [Push to a Registry](#6-push-to-a-registry)
7. [Manage Images](#7-manage-images)
8. [Manage Containers](#8-manage-containers)
9. [Docker Compose Generator](#9-docker-compose-generator)
10. [Upload an Artifact](#10-upload-an-artifact)
11. [Docker Commands Reference](#11-docker-commands-reference)
12. [Settings — Switch AI Provider](#12-settings--switch-ai-provider)
13. [Workflow Cheatsheet](#13-workflow-cheatsheet)
14. [Troubleshooting](#14-troubleshooting)

---

## 1. Getting Started

Open your browser and go to **http://localhost**

You will see the **Dashboard** — your home screen. The left sidebar gives you access to all features.

> **First time?** Make sure the stack is running. From the project folder run `make up-slm` (local AI) or `make up` (cloud AI). See the README for details.

---

## 2. Dashboard

The Dashboard is a quick overview of your Docker environment.

**What you see:**
- **Active containers** — how many containers are currently running
- **Local images** — how many images are stored on your machine
- **Recent builds** — builds you triggered in this session
- **System info** — Docker daemon version, CPU/memory available
- **AI Provider** — which LLM is currently active (shown in the top bar)

Use the sidebar to navigate to any feature.

---

## 3. Generate a Dockerfile

**Sidebar → Generate**

This is the core feature. You describe what you want to build and the AI writes the Dockerfile for you.

### 3a. Plain English Input

1. Type your description in the text box.
   - Good examples:
     - `Python 3.12 FastAPI app, port 8000, uses postgresql and redis`
     - `Node.js 20 Express API with TypeScript, non-root user`
     - `Grafana version 11.4`
     - `Java Spring Boot JAR, needs JRE 21`
     - `Static Go binary, as small as possible`
2. Or click one of the **quick prompt chips** at the top for common use cases.
3. Press **Generate Dockerfile** (or `Cmd+Enter` / `Ctrl+Enter`).
4. Wait for the AI to respond — this takes **10–180 seconds** depending on your AI provider and hardware.

### 3b. What the AI does for you

- **Checks DockerHub** — before generating, it looks up the real image tag on DockerHub. If you ask for `Grafana 12.4` and that version doesn't exist, it tells you and uses the closest real tag.
- **Detects use case** — if you're asking for a well-known app (Grafana, Postgres, Redis, Nginx, etc.) it generates a minimal, correct Dockerfile using the official image. If you're packaging your own code, it chooses the right runtime base image.
- **Applies best practices** — non-root user, version-pinned base image, combined RUN layers, HEALTHCHECK.
- **Lints the result** — Hadolint runs automatically. Any issues appear as warnings in the editor.

### 3c. The Dockerfile Editor (right panel)

After generation, your Dockerfile appears in a **Monaco editor** (the same engine as VS Code):

- **Syntax highlighting** for Dockerfile syntax
- **Lint markers** — orange/red underlines for Hadolint warnings/errors
- **Editable** — click anywhere and modify the Dockerfile directly
- **Decisions panel** — explains why each instruction was chosen

> If you edit the Dockerfile after approving it, the approval is reset — you must re-approve.

**Buttons (top right of editor):**
- **Copy** — copies the full Dockerfile to clipboard
- **Download** — saves it as a `Dockerfile` file to your machine

---

## 4. Human Review (HITL)

**Human-in-the-Loop review is mandatory before building.** This is a safety gate that ensures no Dockerfile runs on your machine without you explicitly checking it.

### How it works

After the Dockerfile is generated, a checklist appears on the **left panel** of the Generate page:

| Checklist item | What to verify |
|---|---|
| Base image is correct and trusted | Is the `FROM` image the one you intended? Is the tag pinned? |
| No secrets or credentials | No passwords, API keys, or tokens hardcoded in `ENV` or `RUN` |
| EXPOSE port(s) match my application | Does the exposed port match what your app listens on? |
| CMD / ENTRYPOINT is correct | Is the start command right for your application? |
| Runs as non-root user | Is there a `USER` instruction switching away from root? |
| All required build ARGs noted | If the Dockerfile uses `ARG`, do you have those values ready? |
| I have read the entire Dockerfile | Scroll through everything — no surprises |

**Check every required item** (marked with a red dot). Optional items can be skipped.

Click **Approve** when done.

### What happens after approval

- A **JWT approval token** (15-minute expiry) is issued and stored in your session.
- The **"Proceed to Build"** button unlocks.
- If you edit the Dockerfile, the token is invalidated and you must re-approve.

> The approval token is tied to a SHA-256 checksum of the Dockerfile. Any change — even one space — requires a new approval.

---

## 5. Build Your Image

**Sidebar → Build** (or click "Proceed to Build" on the Generate page)

### 5a. Configure the build

1. **Image Tag** — enter the tag for your image, e.g. `my-app:1.0.0` or `grafana-custom:latest`
   - Format: `name:tag` or `registry/namespace/name:tag`
2. **Approval badge** — must show green "HITL Approved" before the Build button activates.

### 5b. Build Context (for Dockerfiles with COPY instructions)

If your Dockerfile copies files from your project (e.g. `COPY requirements.txt .`), you need to provide those files. Choose one of three options:

**No Context** (default)
- Works for Dockerfiles that don't COPY local files — official app images (Grafana, Postgres, etc.), builds that download everything via `RUN wget` / `apt-get`, etc.

**Upload ZIP**
- Zip your project folder and upload it here.
- The ZIP is extracted into the build context before Docker runs.
- How to create the ZIP:
  ```bash
  # From your project root:
  zip -r ../myproject.zip .
  # Then upload myproject.zip in the UI
  ```
- Supports: `.zip`, `.tar.gz`, `.tgz`, `.tar.bz2` (max 500 MB)

**Git URL**
- Paste a public Git repository URL (e.g. `https://github.com/your-org/your-repo.git`).
- The backend clones it (`--depth 1`) and uses it as the build context.
- Your Dockerfile is placed at the root of the cloned repo.

### 5c. Start the build

Click **Build Image**. The right panel shows the **real-time build terminal**:

```
Extracting build context (12 KB)...
Build context extracted
Step 1/5 : FROM python:3.12-slim
 ---> a1b2c3d4
Step 2/5 : WORKDIR /app
 ---> Running in ff3c2a1d
...
Successfully built 9f82e5
Successfully tagged my-app:1.0.0
```

When the build completes, you see a result card showing:
- ✅ **Build successful** — Image ID, build duration, image size
- ❌ **Build failed** — error message (check the terminal for full logs)

> A successful build means the image is now available locally on your machine. You can verify with `docker images`.

---

## 6. Push to a Registry

**Sidebar → Push**

After a successful build, push the image to any Docker registry.

### Supported registries

- **Docker Hub** — `docker.io/youruser/yourimage:tag`
- **GitHub Container Registry** — `ghcr.io/youruser/yourimage:tag`
- **AWS ECR** — `123456789.dkr.ecr.us-east-1.amazonaws.com/yourimage:tag`
- **Google Artifact Registry** — `us-docker.pkg.dev/project/repo/image:tag`
- **Azure Container Registry** — `yourregistry.azurecr.io/image:tag`
- **Any private registry** — just enter the full URL

### How to push

1. Select the image from the dropdown (populated from your last build)
2. Enter the full target tag including registry prefix
3. Enter registry credentials if required
4. Click **Push**

> **Tip:** For Docker Hub, your username is your Docker Hub account name. For private registries, check your registry's documentation for the credential format.

---

## 7. Manage Images

**Sidebar → Images**

Shows all Docker images currently on your local machine.

**What you can do:**
- **Search/filter** by name or tag
- **Inspect** — click any image to see full metadata (architecture, OS, layers, labels, created date)
- **Tag** — add a new tag to an existing image (useful before pushing)
- **Remove** — delete an image (with optional force flag for images used by stopped containers)
- **Prune** — remove all dangling (untagged) images in one click — frees disk space

**Columns shown:**
- Repository · Tag · Image ID · Created · Size

---

## 8. Manage Containers

**Sidebar → Containers**

Shows all containers — running and stopped.

**Toggle "Show all"** to include stopped containers.

**What you can do:**
- **View status** — running, exited, paused, created
- **View logs** — click a container → Logs tab to see its output (last 100 lines)
- **Stop** — gracefully stops a running container
- **Remove** — deletes a stopped container

> Docker Toolkit never starts containers for you (that's intentional — use `docker run` or Compose for that). It only manages existing ones.

---

## 9. Docker Compose Generator

**Sidebar → Compose**

Describe a multi-service setup in plain English and get a ready-to-use `docker-compose.yml`.

**Examples to try:**
- `A web app with PostgreSQL database and Redis cache`
- `WordPress with MySQL and Nginx reverse proxy`
- `Prometheus + Grafana monitoring stack`
- `Kafka with Zookeeper and a schema registry`

The generator produces:
- Named volumes for persistent data
- Healthchecks on all services
- Explicit networks (no default bridge)
- `restart: unless-stopped` for production readiness
- Environment variables with sensible defaults

**After generation:**
- Edit the YAML in the built-in editor
- Copy to clipboard or download as `docker-compose.yml`

---

## 10. Upload an Artifact

**Sidebar → Generate → "Upload Artifact" tab**

Already have a compiled artifact? Upload it and get a Dockerfile automatically.

**Supported artifact types:**

| File type | What Docker Toolkit does |
|---|---|
| `.jar` / `.war` | Detects Java runtime version, uses eclipse-temurin JRE alpine |
| `.zip` / `.tar.gz` | Inspects contents for `package.json`, `requirements.txt`, `pom.xml`, etc. to detect language |
| ELF binary (Linux) | Detects if statically linked → `FROM scratch`, else picks minimal runtime |
| `.deb` | Uses `debian:bookworm-slim`, `dpkg -i` install |
| `.rpm` | Uses `rockylinux:9-minimal`, `rpm -i` install |
| Mach-O / PE | Detected as non-Linux binary, suggests cross-compilation approach |

**Steps:**
1. Drag and drop your file onto the upload zone (or click to browse)
2. The analyzer reads the file contents and detects language/runtime/ports
3. Click **Generate from Artifact**
4. Review and proceed with the normal HITL → Build flow

---

## 11. Docker Commands Reference

**Sidebar → Commands**

A searchable reference of common Docker commands with AI-powered explanations.

**How to use:**
- Browse the command list by category (images, containers, networking, volumes, compose, etc.)
- Click any command to see a full explanation
- Or paste your own command into the **"Explain this command"** box and get an instant AI explanation

**Example — paste this and click Explain:**
```
docker run -d --name myapp -p 8080:8080 -v /data:/app/data --restart unless-stopped myimage:1.0
```

The AI breaks down every flag and option in plain English.

---

## 12. Settings — Switch AI Provider

**Sidebar → Settings**

Configure which AI model powers the Dockerfile generation.

### Switch provider

1. Go to Settings → **AI Engine**
2. Select a provider from the dropdown
3. Enter the API key if required
4. Click **Test Connection** to verify
5. Click **Save & Switch**

Changes take effect immediately — no restart needed.

### Provider recommendations by use case

| Use case | Recommended provider |
|---|---|
| Fully offline / no API cost | Ollama + `qwen2.5-coder:7b` |
| Best quality Dockerfiles | OpenAI `gpt-4o` or Anthropic `claude-sonnet-4-6` |
| Fastest response | Groq `llama-3.1-70b-versatile` |
| Free tier available | Google Gemini `gemini-1.5-flash` |
| Corporate / air-gapped | Azure OpenAI or AWS Bedrock |

### Ollama model management

If using Ollama, you can pull new models from Settings → **Ollama Models**, or via terminal:

```bash
make pull-model MODEL=qwen2.5-coder:7b
```

---

## 13. Workflow Cheatsheet

### Containerize an existing application

```
1. Sidebar → Generate
2. Describe your app in plain English
   e.g. "Python 3.12 FastAPI, port 8000, needs psycopg2"
3. Wait for Dockerfile to appear in editor
4. Review + edit if needed
5. Complete HITL checklist → Approve
6. Sidebar → Build
7. Set image tag: myapp:1.0.0
8. Upload ZIP tab → upload your project files
9. Click Build Image
10. Image is ready locally
```

### Run an official app (Grafana, Postgres, etc.)

```
1. Sidebar → Generate
2. Type: "Grafana 11.4 with admin password set to mysecret"
3. AI generates: FROM grafana/grafana:11.4.0 + ENV GF_SECURITY_ADMIN_PASSWORD=mysecret
4. No context needed (official image, no local files to COPY)
5. Complete HITL → Approve → Build
```

### Build from a GitHub repo

```
1. Generate your Dockerfile
2. HITL → Approve
3. Sidebar → Build
4. Git URL tab → paste your repo URL
5. Build Image
```

### Clean up disk space

```
1. Sidebar → Images → Prune (removes untagged/dangling images)
2. Sidebar → Containers → remove stopped containers
```

---

## 14. Troubleshooting

### "Generated Dockerfile will appear here" — nothing happens after clicking Generate

- The AI is still processing — with Ollama on CPU this takes 1–3 minutes. Watch for the spinner on the button.
- If it stays blank after 5 minutes: open browser DevTools (F12) → Console tab for errors.
- Check that the backend is healthy: `docker logs docker-toolkit-backend | tail -20`

### Build fails: "Dockerfile has not been approved"

- You must complete the HITL checklist before building. Go back to the Generate page, check all required items, and click Approve.
- Approval tokens expire after 15 minutes. If it's been a while, approve again.

### Build fails: "file not found in build context: stat requirements.txt"

- Your Dockerfile has a `COPY` instruction but no project files were provided.
- On the Build page, use the **Upload ZIP** or **Git URL** tab to provide your project files.

### Build fails: "connect EACCES /var/run/docker.sock"

- The backend container lost its Docker socket access. Run: `docker compose up -d backend`

### DockerHub warning: "Tag X.X not found"

- The version you requested doesn't exist on DockerHub. The AI picked the closest real tag.
- Check the **Warnings** section in the editor panel — it shows what tag was actually used.

### Ollama: "model requires more system memory than is available"

- The model is too large for your available RAM.
- Switch to a smaller model: `make pull-model MODEL=qwen2.5-coder:3b`
- Update `OLLAMA_MODEL=qwen2.5-coder:3b` in `.env` and restart: `docker compose up -d backend`

### "fetch failed" error in the backend

- Ollama is not running or is still loading the model (first load takes 30–60 seconds).
- Check Ollama status: `docker logs docker-toolkit-ollama | tail -20`
- Wait 60 seconds after `make up-slm` before trying to generate.

### The UI is blank / not loading

- Check all containers are healthy: `docker ps`
- Check nginx: `docker logs docker-toolkit-nginx`
- Hard refresh: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows/Linux)

### How to fully reset

```bash
make clean          # removes all containers + volumes (data will be lost)
make setup          # re-create .env from template
make up-slm         # start fresh
```

---

*For developer setup, API docs, and contributing guide see [README.md](./README.md).*
