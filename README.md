# vaalitentti.fi

AI-powered political "vaalitentti" (election grilling) platform for the 2027 Finnish parliamentary elections.

An aggressive AI interviewer grills **every** candidate on their political positions — exposing contradictions, challenging weak stances, and holding them accountable. Candidates can voluntarily defend themselves in a real-time public chat. The result is published as political satire and entertainment.

**Performance art first, journalism second.**

## Architecture

Turborepo monorepo with five packages:

```
packages/
  shared/      — Domain types, constants, YAML loaders, AI personality config, i18n
  content/     — YAML data files (candidates, parties, constituencies, roasts)
  frontend/    — Next.js static site (public-facing)
  portal/      — Vite + React SPA (candidate-facing chat)
  backend/     — Hono server, PostgreSQL, AI integration, SSE streaming
```

**Public site** (`frontend`) — Fully static, CDN-ready. Displays AI-generated candidate roasts, tentti transcripts, party/constituency pages, and search.

**Candidate portal** (`portal`) — Dynamic SPA where candidates face the AI in real-time streaming chat. Sessions persist across browser restarts.

**Backend API** (`backend`) — Hono server with PostgreSQL (Drizzle ORM), stub auth, session lifecycle management, AI chat with SSE streaming, transcript export, and GitHub Actions rebuild triggers.

## Prerequisites

- **Node.js v24** and **npm v11**
- **PostgreSQL** running locally (default: `localhost:5432`, database: `vaalitentti`, user/password: `postgres/postgres`)

## Quick Start

```bash
# Install dependencies
npm ci

# Set up the database
npm run db:migrate --workspace=@vaalitentti/backend
npm run db:seed --workspace=@vaalitentti/backend

# Start all services
npm run dev
```

Services:

| Service       | URL                    | Description                  |
| ------------- | ---------------------- | ---------------------------- |
| Public site   | http://localhost:3000   | Next.js static site          |
| Backend API   | http://localhost:3001   | Hono server + health: `/health` |
| Portal        | http://localhost:5173   | Vite React SPA               |

## Scripts

```bash
npm run build          # Build all packages (via Turborepo)
npm run dev            # Start all services in dev mode
npm run lint           # ESLint all packages
npm run format         # Prettier check
npm run format:fix     # Prettier auto-fix
npm run typecheck      # TypeScript type-check all packages
npm run test           # Vitest unit/integration tests
npm run test:e2e       # Playwright E2E tests
npm run test:e2e:local # Full E2E with auto-provisioned PostgreSQL (Docker)
```

## Environment Variables

| Variable                      | Required | Description                                         |
| ----------------------------- | -------- | --------------------------------------------------- |
| `ANTHROPIC_API_KEY`           | No*      | Anthropic API key for AI chat                       |
| `OPENAI_API_KEY`              | No*      | OpenAI API key (alternative provider)               |
| `GOOGLE_GENERATIVE_AI_API_KEY`| No*      | Google AI key (alternative provider)                |
| `AUTH_PROVIDER`               | No       | Auth provider (`stub` in dev, default)              |
| `BUILD_SECRET`                | No       | Protects the transcript export endpoint             |
| `SKIP_TRANSCRIPT_FETCH`       | No       | Set `true` to build frontend without backend        |
| `VAALITENTTI_DB_HOST`         | No       | PostgreSQL host (default: `localhost`)               |
| `VAALITENTTI_DB_PORT`         | No       | PostgreSQL port (default: `5432`)                    |
| `VAALITENTTI_DB_NAME`         | No       | Database name (default: `vaalitentti`)               |
| `VAALITENTTI_DB_USER`         | No       | Database user (default: `postgres`)                  |
| `VAALITENTTI_DB_PASSWORD`     | No       | Database password (default: `postgres`)              |

*At least one AI provider API key is needed for full portal functionality. Without one, AI responses use placeholder text.

## Authentication

Auth uses a provider-based abstraction (`packages/backend/src/auth/`). In development, the **stub provider** is active by default — no real authentication needed. The portal includes a dev auth selector to impersonate any candidate.

The abstraction is designed so real providers (Suomi.fi, OAuth, magic links) can be plugged in as a configuration change.

## AI System

The AI personality is configured via YAML (`packages/shared/config/default-personality.yml`) — system prompts, grilling rules, and guardrails are all pluggable. The architecture supports swapping in a different value framework without code changes.

LLM provider selection is abstracted via the Vercel AI SDK, supporting Anthropic, OpenAI, and Google as backends.

## Content Data

Candidate, party, constituency, and roast data is stored as YAML files in `packages/content/data/`. Validate content with:

```bash
npm run validate --workspace=@vaalitentti/content
```

## CI/CD

- **CI workflow** (`.github/workflows/ci.yml`): Runs type-check, lint, format, unit tests, build, and E2E tests on every push/PR.
- **Rebuild workflow** (`.github/workflows/rebuild.yml`): Webhook-triggered static site rebuild when tentti sessions are finalized.

## Project Structure

```
.github/workflows/     CI and rebuild workflows
e2e/                   Cross-system Playwright tests
packages/
  shared/              Domain types, loaders, i18n, personality config
  content/             YAML data (candidates, parties, constituencies, roasts)
  frontend/            Next.js static site
    src/app/           Pages (candidates, parties, constituencies, search)
    src/components/    Brutalist design system components
    src/lib/           Content loading, ranking, search
    e2e/               Frontend-specific Playwright tests
  portal/              Vite + React candidate portal
    src/components/    Chat, auth, session screens
    src/store/         Zustand stores (auth, chat, session)
    src/lib/           API client with SSE support
    e2e/               Portal-specific Playwright tests
  backend/             Hono API server
    src/db/            Drizzle schema, migrations, DAL
    src/auth/          Auth abstraction + stub provider
    src/tentti/        Session lifecycle, state machine, streaming
    src/ai/            LLM provider abstraction, prompt builder
    src/rebuild/       Transcript export, GitHub Actions trigger
scripts/               E2E environment setup
```

## License

Private.
