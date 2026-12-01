
---
name: Image Keeper catalog
overview: "Build Image Keeper as a Docker-deployable FastAPI + React catalog, modeled on Tool Stash, for operating-system ISOs: one OS page with many releases, rich researched profiles, and screenshots or logos saved from official pages or uploaded by hand."
todos:
  - id: scaffold
    content: Scaffold FastAPI + Vite app, Dockerfiles, compose (host Ollama and bundled Ollama), health, version, and LLM settings adapted from Tool Stash
    status: in_progress
  - id: model-api
    content: Add OS, release, ISO artifact, and picture models, CRUD, duplicate checks, media upload/serve, and zip import/export
    status: pending
  - id: research
    content: Adapt research streaming to OS profiles, releases, ISO rows, and selectable image candidates downloaded on save
    status: pending
  - id: ui
    content: Build Browse, Add, OS detail, Release detail, Suggest, and Settings, including galleries and manual uploads
    status: pending
  - id: readme
    content: Write README with compose usage and Docker Hub image names; add the publish workflow without pushing
    status: pending
isProject: false
---
# Image Keeper

New app in [D:\Codings\Image Keeper](D:\Codings\Image Keeper) (the folder is empty). Same runtime shape as [D:\Codings\Tool-Stash](D:\Codings\Tool-Stash): FastAPI, React (Vite), SQLite on a Docker volume, nginx frontend, Claude / OpenAI / Ollama / custom OpenAI-compatible endpoints. Provider, settings, and web-search code are adapted from Tool Stash rather than reinvented. ISO binaries are not downloaded or stored. Download URLs, filenames, sizes, and checksums are text. Pictures are files.

## Record shape

```mermaid
flowchart TD
  OS[OperatingSystem]
  Rel[Release]
  Iso[IsoArtifact]
  Img[Picture]
  OS --> Rel
  Rel --> Iso
  OS --> Img
  Rel --> Img
```

**Operating system** (one page, e.g. ZimaOS): name, short description, category, homepage, docs, source, license, what it is based on, what it is, who it is for, highlights, tags, personal notes, original query, logo.

**Release** (many per OS): version, optional codename, release date, channel (`stable`, `beta`, `nightly`, `lts`), summary, highlights, hardware notes, install notes, download-page URL, release-notes URL, personal notes.

**ISO artifact** (many per release, text only): architecture (`amd64`, `arm64`, …), edition (`installer`, `live`, `netinstall`, …), filename, size, download URL, SHA-256, checksum URL.

**Picture**: logo on the OS, or screenshot on a release. Source is `research` or `upload`. Stored under `/data/media`, served by the API. Caption, source page URL, sort order. Remote candidates are chosen on the review screen, then downloaded into the volume on save. Manual upload is available on the OS page and on each release (jpeg, png, webp, gif; size cap about 8 MB). Private and local URLs stay blocked, same rule as Tool Stash’s fetcher.

Default categories the agent is steered toward: NAS and Storage, Homelab, Desktop, Server, Hypervisor, Firewall and Router, Media, Live and Rescue, Embedded and SBC, Other. Tags stay lowercase kebab-case.

Duplicate rules: OS name (case-insensitive) or homepage identity blocks a second OS. Inside one OS, version + channel must be unique. Import skips duplicates and does not overwrite.

## Pages

- **Browse** (`/`) — OS cards, newest first. Search name or description. Filter by category and tag. Card shows logo, name, category, description, latest release version, and a few tags. Export and import live here.
- **Add OS** (`/add`) — name or URL, duplicate check, live research stream, then review and save.
- **OS detail** (`/os/:id`) — full profile, logo, release list, notes, edit, re-research, delete. Add a release by hand without research.
- **Release** (`/os/:id/releases/:releaseId`) — highlights, requirements, install notes, ISO table (arch, edition, size, checksum, download link), screenshot gallery, notes, edit, delete.
- **Suggest** (`/suggest`) — describe hardware or a job; the model recommends OSes already in the catalog first, and may name one or two outsiders as not in the catalog.
- **Settings** (`/settings`) — same custom OpenAI-compatible endpoints as Tool Stash. Navbar switches provider and model.
- Unknown routes go back to Browse. Footer shows frontend and backend versions.

## Research

Query is an OS name or a site URL (ZimaOS, CasaOS, TrueNAS, a download page). The agent grounds the draft in this session’s search hits and fetched pages, prefers the official site and download or release pages, and does not invent download URLs, checksums, or image URLs.

Streamed review payload:

- OS profile fields above
- Recent releases (current stable plus a few others found), each with its ISO rows
- Candidate pictures: absolute URL, alt text, and whether it looks like a logo or a screenshot

Review is fully editable. Image candidates render as selectable thumbnails via a short-lived backend proxy. Only checked images are downloaded on save. If research fails, the partial draft remains editable. Re-research from the OS page proposes an updated profile and new releases; personal notes and pictures already saved are kept. A second duplicate check on save returns 409 if the same OS was added meanwhile.

Web research stays DuckDuckGo plus page fetch, with optional Ollama web search when `OLLAMA_API_KEY` is set. HTML fetches also collect `og:image`, `img`, and `srcset` URLs for the candidate list. Tiny icons and tracking pixels are dropped.

## Import, export, Docker

- **Export** downloads `image-keeper-YYYYMMDD.zip`: `catalog.json` plus the `media/` files. JSON has `version`, `exported_at`, and `operating_systems` with nested releases, ISO rows, and picture metadata. Database ids are not exported.
- **Import** accepts that zip, or a JSON catalog / array. Pictures are restored from the zip when present, otherwise left as source URLs the user can fetch again. Counts: imported, skipped duplicates, invalid rows.

Compose matches Tool Stash: backend `8001:8000`, frontend `3000:80`, `./data` for `imagekeeper.db`, `llm-settings.json`, and `media/`. Health at `/health` and `/api/health`. `APP_VERSION` baked at image build. API keys are runtime env only. Compose variants: Ollama on the host, or a bundled Ollama service that pulls a small model. GitHub Action publishes `image-keeper-backend` and `image-keeper-frontend` for `linux/amd64` and `linux/arm64`, same pattern as [D:\Codings\Tool-Stash\.github\workflows\docker-publish.yml](D:\Codings\Tool-Stash\.github\workflows\docker-publish.yml). Images are not pushed in this task.

Demo mode and a Vercel preview are left out. This build is the self-hosted Docker app.

## Build order

Scaffold from Tool Stash’s layout (`backend/app` providers, `websearch.py`, `llm_settings.py`, frontend navbar and settings), then replace the tool model and pages with OS, release, ISO, and picture flows. README documents `docker compose up` and the Hub image names under `nerdygamer611` once published.
