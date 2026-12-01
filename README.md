# Image Keeper

Self-hosted operating system ISO catalog built with FastAPI, React (Vite), and SQLite.

Image Keeper tracks operating systems, their release histories, ISO artifact metadata (architecture, edition, filename, size, download URL, SHA-256), and saved logos or screenshots—without downloading or storing bulky ISO binaries.

## Quick start (Docker Compose)

### 1. With host Ollama or cloud LLM API keys

Create a `.env` file (or export environment variables):

```env
LLM_PROVIDER=claude
ANTHROPIC_API_KEY=sk-ant-...
# Or OpenAI:
# LLM_PROVIDER=openai
# OPENAI_API_KEY=sk-...
# Or Ollama running on the host:
# LLM_PROVIDER=ollama
# OLLAMA_BASE_URL=http://host.docker.internal:11434
# OLLAMA_MODEL=llama3.1
# Optional: Ollama Cloud Web Search
# OLLAMA_API_KEY=...
```

Start the stack:

```bash
docker compose up --build -d
```

- Frontend UI: http://localhost:3000
- Backend API & health: http://localhost:8001/health
- Persistent data (`imagekeeper.db`, `llm-settings.json`, `media/`): `./data`

### 2. With bundled Ollama

To run an isolated Ollama container alongside the app (automatically pulling `llama3.2:3b` by default):

```bash
docker compose -f docker-compose.yml -f docker-compose.ollama.yml up --build -d
```

## Prebuilt Docker Hub images

Multi-arch images (`linux/amd64`, `linux/arm64`) are configured to publish via `.github/workflows/docker-publish.yml`:

- `nerdygamer611/image-keeper-backend`
- `nerdygamer611/image-keeper-frontend`

## Features

- **Browse** (`/`): Search by name or description, filter by category and tag, export (`image-keeper-YYYYMMDD.zip` with `catalog.json` + `media/`), and import `.zip` or `.json` catalogs.
- **Add OS** (`/add`): Duplicate check by name or homepage, live web research stream (DuckDuckGo + official page fetch), editable draft with release & ISO tables, and selectable candidate images downloaded on save.
- **OS Detail** (`/os/:id`): Full OS profile, logo/screenshot uploads, personal notes, re-research with preserved notes/pictures, and manual release creation.
- **Release Detail** (`/os/:id/releases/:releaseId`): Release notes, hardware/install notes, ISO artifact table, screenshot gallery with manual upload, and release editing.
- **Suggest** (`/suggest`): Describe hardware or a workload; recommends matching OSes from your catalog first.
- **Settings** (`/settings`): Add, test, and manage custom OpenAI-compatible LLM endpoints.
