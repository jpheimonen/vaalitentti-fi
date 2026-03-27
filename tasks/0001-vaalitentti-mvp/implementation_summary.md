# Implementation Summary

## Overview

A full MVP of vaalitentti.fi has been implemented — an AI-powered political "vaalitentti" (election grilling) platform for the 2027 Finnish parliamentary elections. The system consists of a statically-generated public site displaying AI-generated candidate roasts and tentti transcripts, and a dynamic candidate portal where candidates face an AI interviewer in real-time streaming chat. Built as a Turborepo monorepo with five packages (shared, content, frontend, portal, backend) using TypeScript, Next.js, Vite+React, Hono, Drizzle/PostgreSQL, and a brutalist/punk design aesthetic.

## Key Changes

- **Monorepo infrastructure** (Step 001): Turborepo with 5 packages, TypeScript configs, ESLint, Prettier, Vitest, Playwright, Tailwind CSS
- **Shared domain types & constants** (Step 002): All domain types (Candidate, Party, Constituency, Roast, TenttiSession, ChatMessage, AuthContext) and session state constants
- **YAML content loaders & validation** (Step 003): Typed loaders for all YAML entities with cross-reference validation and descriptive error reporting
- **AI personality config & i18n** (Step 004): Pluggable AI personality system with configurable system prompts, grilling rules, guardrails; full i18n infrastructure with English strings
- **Mock content data** (Step 005): 27 candidates across 13 constituencies and 8 parties, 14 roasts, 2 party roasts, validation script
- **Database schema & DAL** (Step 006): PostgreSQL with Drizzle ORM — candidates, tentti_sessions, chat_messages tables with typed data access layer and seeding
- **Auth abstraction** (Step 007): Provider-based auth with stub implementation for development, production safety guard, Hono middleware
- **Session lifecycle** (Step 008): Create/resume/send-message/end-tentti endpoints with state machine enforcement (active → finalized states)
- **AI chat with SSE streaming** (Step 009): Vercel AI SDK integration with system prompt construction from personality config + candidate data, SSE streaming, connection-drop resilience
- **Session timeout enforcement** (Step 010): Periodic detection and auto-finalization (1-week response timeout, 1-month hard limit) with race condition handling
- **Transcript export & rebuild trigger** (Step 011): Build-secret-protected export endpoint, post-finalization hook, GitHub Actions webhook trigger
- **Brutalist design system** (Step 012): Dark theme, monospace fonts, high-contrast colors, candidate/party cards, chat transcript component, empty states
- **Candidate pages** (Step 013): Static generation per candidate with roast, transcript, metadata, vaalikone answers, SEO tags
- **Party/constituency/front pages** (Step 014): Party pages with roasts and candidate listings, constituency browse, front page with featured content ranking
- **Search & translate button** (Step 015): Build-time search index, client-side search with party/constituency filters via Zustand, joke translate button
- **Portal shell** (Step 016): React SPA served by backend, dev auth selector, API client, start/completed screens, session routing
- **Live chat with SSE** (Step 017): Real-time streaming chat via Vercel AI SDK, Zustand state management, auto-scroll, end session control, error handling
- **CI/CD workflows** (Step 018): GitHub Actions for build/test/lint on push/PR, webhook-triggered static rebuild, E2E test environment setup script
- **Playwright E2E tests** (Step 019): Public site tests (navigation, roasts, transcripts, search, translate), portal tests (auth, tentti flow, chat), cross-system integration test

## Files Modified

This is a greenfield project — all 341 files were created from scratch. Key directories:

- `packages/shared/src/` — Domain types, constants, YAML loaders, AI personality config, i18n system
- `packages/content/data/` — YAML content files (candidates, parties, constituencies, roasts)
- `packages/backend/src/` — Hono server, database schema/DAL, auth, tentti session management, AI integration, transcript export
- `packages/frontend/src/` — Next.js static site with candidate/party/constituency/search pages, design system components
- `packages/portal/src/` — React SPA with chat screen, SSE streaming, session management, dev auth
- `.github/workflows/` — CI and rebuild workflows
- `scripts/e2e-env.sh` — E2E test environment setup script
- `e2e/` — Cross-system Playwright tests
- `packages/frontend/e2e/` — Frontend Playwright tests
- `packages/portal/e2e/` — Portal Playwright tests

## How to Test

### Prerequisites
1. **Node.js v24** and **npm v11** must be installed
2. **PostgreSQL** must be running locally (default: `localhost:5432`, database: `vaalitentti`, user/password: `postgres/postgres`)

### Start Services
1. Run `npm ci` from the repo root to install dependencies
2. Run `npm run db:migrate --workspace=@vaalitentti/backend` to apply database migrations
3. Run `npm run db:seed --workspace=@vaalitentti/backend` to populate candidate data
4. Run `npm run dev` to start all services:
   - **Public site**: http://localhost:3000
   - **Backend API**: http://localhost:3001
   - **Portal**: http://localhost:5173

### Testing the Public Site (http://localhost:3000)
1. Visit the front page — verify brutalist design, featured roasts, party cards, navigation
2. Click a candidate card → candidate page with roast, metadata, vaalikone answers
3. Navigate to party pages → party roast (for SDP/KOK), candidate listings
4. Navigate to constituency pages → candidate listings grouped by district
5. Use `/search` → search by name, filter by party/constituency
6. Click the translate button (globe icon in header) → verify joke Finnish roast message appears

### Testing the Portal (http://localhost:5173)
1. Use the dev auth selector to pick a candidate (e.g., "matti-virtanen")
2. A candidate with no session → sees start screen with language selection
3. Click "Start Tentti" → AI opening message streams in via SSE
4. Send messages → AI responses stream back in real-time
5. Refresh the page → session resumes with full message history
6. Click "End Session" → confirmation dialog → completed screen with read-only transcript
7. Pick a different candidate and repeat to test different flows

### Testing Notes
- The AI integration requires an API key (set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GOOGLE_GENERATIVE_AI_API_KEY`). Without an API key, the backend logs a warning — AI responses may use placeholder text.
- `AUTH_PROVIDER` defaults to `stub` in development — no real auth needed.
- Transcript export endpoint (`/api/transcripts`) is protected by `BUILD_SECRET` env var.

## Service Status
**Status: Auto-Configured**

Auto-configured `start_services` in `mp-sw-factory.yaml`. The project uses `npm run dev` via Turborepo to start all three services simultaneously:
- Frontend (Next.js) on port 3000
- Backend (Hono) on port 3001
- Portal (Vite) on port 5173

PostgreSQL is required as an external dependency and must be running before starting services. Database migrations and seeding should be run first.

## Notes/Concerns

- **AI API Key required for full portal testing**: Without an LLM provider API key, the AI chat in the portal will not generate real responses. Set one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GOOGLE_GENERATIVE_AI_API_KEY` to test the full AI grilling experience.
- **PostgreSQL dependency**: A running PostgreSQL instance is needed for backend/portal testing. The E2E setup script (`scripts/e2e-env.sh --local`) can spin up a temporary PostgreSQL via Docker if preferred.
- **Static site without backend**: The frontend can be built standalone with `SKIP_TRANSCRIPT_FETCH=true npm run build` — it gracefully falls back to "no tentti yet" empty states when the backend transcript endpoint is unavailable.
- **Cross-system E2E test**: The test that verifies a completed tentti appears on the public site after rebuild is tagged separately and requires a full build cycle — it is inherently slower than other E2E tests.
