# Architecture

## Components Affected

Since this is a greenfield project, all components are new. They are organized as five Turborepo packages plus root-level configuration.

### Package: `shared`

The shared package is the foundation that all other packages depend on. It contains:

- **Type definitions** for all domain entities: candidates, parties, constituencies, roasts, tentti sessions, chat messages, and user/auth context. Every other package imports types from here rather than defining their own.
- **AI personality configuration types and loaders** — defines the shape of a pluggable AI personality (system prompts, tone parameters, grilling rules) and provides utilities to load personality configs from files. The personality is never hardcoded; it is always loaded from configuration. This is the extension point where the sister project will plug in its value framework later.
- **i18n infrastructure** — translation key definitions, locale types, and string lookup utilities. English strings are the only content initially, but the infrastructure supports adding locales as a data change.
- **Content loading utilities** — functions to read and parse YAML content files (candidates, parties, roasts) into typed objects. Used by both the frontend build process and the backend.
- **Constants and enums** — session states (active, finalized-by-candidate, timed-out-response, timed-out-hard-limit), supported languages, party identifiers, constituency identifiers.

### Package: `content`

A data package containing YAML files and a validation script that checks all content files against the schemas defined in the shared package:

- **Candidate data files** — one YAML file per candidate containing all metadata: name, party, constituency, photo URL, social media links, campaign website, incumbent status, political history, committee memberships, voting record, and their vaalikone answers.
- **Party data files** — one YAML file per party with party metadata and the aggregated party-level roast.
- **Constituency reference data** — the list of vaalipiirit (constituencies) with their names and any relevant metadata.
- **Roast files** — one YAML file per candidate containing the pre-generated AI roast (structured with metadata like generation timestamp, model used, and the roast content itself). Separate from candidate data so roasts can be regenerated independently.
- **Mock/seed data** — a representative set of candidates from the 2023 eduskuntavaalit for development and testing. Enough to exercise all features (multiple constituencies, multiple parties, some with roasts, some without).

### Package: `frontend`

The Next.js static site serving vaalitentti.fi:

- **Static page generation** — at build time, reads all YAML content from the `content` package and all finalized tentti transcripts from the backend (via a build-time data fetch or exported files), then generates static HTML pages for every candidate, every party, every constituency, and the front page.
- **Candidate pages** — display the candidate's roast, their tentti transcript (if they completed one), and their rich metadata. The page has two distinct content sections: the roast (always present) and the transcript (conditionally present).
- **Party pages** — display the party-level roast and a listing of all party candidates with links to their individual pages.
- **Constituency pages** — list all candidates in a given vaalipiiri with basic metadata and links to individual pages.
- **Front page** — a curated/ranked view of featured candidates and parties. Basic ranking logic computed at build time: boost recently completed tentit, apply simple scoring. The ranking algorithm is intentionally minimal and will be iterated on later.
- **Search functionality** — client-side search across all candidates by name, with filtering by party and constituency. Since the site is fully static, the search index is built at build time and bundled with the site (a pre-built search index file that the client-side search component reads).
- **Brutalist/punk design system** — a set of reusable UI components built with Tailwind CSS that establish the visual language: bold typography, high contrast, raw edges, confrontational aesthetic. Components are small, focused, and composable.
- **Joke translate button** — a global UI element that, when clicked, displays a pre-generated humorous roast message instead of actual translation. The roast message itself is stored as content, not hardcoded in the component.
- **i18n wiring** — all user-facing strings go through the i18n system from the shared package. English only for now, but the plumbing is in place.

### Package: `portal`

A React SPA serving the candidate-facing tentti chat interface on portal.vaalitentti.fi. Built as a separate package from the backend to maintain clean separation of concerns — the backend handles API logic, the portal handles the interactive UI. The portal is built to static assets that the Hono backend serves.

- **Chat interface** — the real-time tentti chat UI with SSE streaming of AI responses. Uses the Vercel AI SDK's client-side streaming utilities to consume SSE streams from the backend. Displays AI and candidate messages with live streaming feedback.
- **Session screens** — the start screen (language selection, rules explanation), active chat screen, and completed/finalized session screen. The portal determines which screen to show based on the candidate's session state fetched from the backend.
- **Developer auth integration** — a development-only mechanism to set the stub auth identity (candidate selector UI or URL parameter) that gets sent with all API requests to the backend.
- **State management** — uses Zustand for managing chat state, session state, and UI state.
- **Brutalist design** — extends the same Tailwind CSS design system from the frontend package, adapted for the chat interface context.
- **i18n wiring** — all portal UI text comes from the shared i18n system.

### Package: `backend`

The Hono server powering portal.vaalitentti.fi:

- **Authentication middleware** — an abstraction layer that resolves the current user (candidate) from the request. The MVP implementation is a stub that reads the candidate identity from a header or query parameter, making it trivial to impersonate any candidate during development. The abstraction is designed so that swapping in a real auth provider (Suomi.fi, magic links, OAuth) means implementing a new provider behind the same interface — no changes to route handlers or business logic.
- **Tentti session management** — handles the lifecycle of a tentti session: creation (when a candidate starts their tentti), message exchange (candidate sends a message, AI responds via streaming), resume (candidate returns and loads full history), finalization (candidate ends session, response timeout, or hard limit). Sessions stay active until finalized — there is no "paused" state. Enforces the one-session-per-candidate rule.
- **AI chat integration** — uses the Vercel AI SDK to communicate with the configured LLM provider. Loads the AI personality configuration from the shared package. Constructs the system prompt by combining the personality config with the specific candidate's vaalikone data and metadata. Streams AI responses back to the client via SSE.
- **Session timeout enforcement** — a mechanism (cron job, scheduled task, or check-on-access pattern) that detects sessions where the candidate hasn't responded within one week or where the session has exceeded one month total. Timed-out sessions are automatically finalized and their transcripts published.
- **Transcript publication** — when a session is finalized (by any means), the backend exports the transcript in a format consumable by the frontend build process, then triggers a GitHub Actions webhook to initiate a static site rebuild.
- **Database access layer** — all PostgreSQL access goes through a data access layer built on Drizzle ORM. Tables needed: candidates (mirroring the YAML data for portal use), tentti sessions (status, timestamps, candidate reference, language), chat messages (session reference, role, content, timestamp). The data access layer is the single source of truth for tentti-related data.
- **Transcript export endpoint** — an endpoint (or build script) that the frontend's static build process calls to fetch all finalized tentti transcripts. This bridges the dynamic backend data into the static frontend build pipeline.
- **Language selection** — candidates choose their preferred language when starting a tentti. This is stored on the session and passed to the AI system prompt so the AI responds in the candidate's chosen language.

## New Entities

Since this is greenfield, all entities are new:

- **Candidate** — a political candidate with rich metadata sourced from Yle vaalikone data. Stored as YAML in the content package (source of truth for the static site) and mirrored in PostgreSQL (for the portal to reference during tentti sessions). Fields include personal info, party affiliation, constituency, political history, committee memberships, voting record, vaalikone answers, social links, and campaign website.
- **Party** — a political party with metadata and an aggregated roast. Stored as YAML. Contains party name, abbreviation, and references to all its candidates.
- **Constituency (Vaalipiiri)** — an electoral district. Stored as YAML reference data. Contains name and region information.
- **Roast** — a pre-generated AI analysis of a candidate's political positions. Stored as YAML, one per candidate. Contains the roast text, metadata about generation (timestamp, model), and optionally a "spiciness" or feature score for front-page ranking.
- **Party Roast** — an aggregated AI analysis of a party's collective positions. Stored within the party YAML file.
- **Tentti Session** — a persistent chat session between a candidate and the AI. Stored in PostgreSQL. Tracks session state (active or finalized with reason), creation time, last activity time, finalization time and reason, candidate reference, and chosen language. Sessions remain active until explicitly finalized — there is no intermediate "paused" state.
- **Chat Message** — an individual message within a tentti session. Stored in PostgreSQL. Tracks the sender role (AI or candidate), message content, and timestamp.
- **AI Personality Config** — the pluggable configuration defining how the AI behaves. Stored as a configuration file (YAML or similar) in the shared package. Contains the base system prompt template, tone/style parameters, and rules for the grilling approach. Designed to be entirely replaceable by the sister project.

## Endpoints

The backend exposes the following behavioral endpoints:

### Portal Authentication
- **Identify current candidate** — resolves who the current user is. In the stub implementation, reads from a dev header/parameter. In production, would integrate with a real identity provider. Returns the candidate's identity and metadata.

### Tentti Session Lifecycle
- **Start a tentti** — creates a new session for the authenticated candidate if they don't already have one. Returns the session with the AI's opening message (streamed). Rejects if the candidate already has a session.
- **Resume a tentti** — retrieves an existing session with its full message history so the candidate can pick up where they left off.
- **Send a message** — the candidate sends a message in their active session. The backend persists the message, sends the full conversation history to the LLM with the personality config and candidate context, and streams the AI's response back via SSE. The AI response is persisted after streaming completes.
- **End a tentti** — the candidate explicitly finalizes their session. Triggers transcript publication and static site rebuild.
- **Get session status** — returns the current state of the candidate's session (active, finalized with reason, etc.) and basic metadata (message count, time remaining, etc.).

### Content Bridge (Build-Time)
- **Export finalized transcripts** — returns all finalized tentti transcripts in a structured format that the frontend build process can consume. Called during static site builds, not by end users.

### Rebuild Trigger
- **Trigger static rebuild** — fires a webhook to GitHub Actions to kick off a frontend rebuild. Called internally after session finalization, not exposed publicly.

## Integration Points

### Content Package → Frontend Build
The frontend's static build process reads YAML files from the content package to generate candidate pages, party pages, constituency pages, and the front page. This is a build-time dependency — the frontend imports content loading utilities from the shared package and reads files from the content package directory. No runtime dependency.

### Backend → Frontend Build (Transcript Bridge)
The frontend build also needs finalized tentti transcripts from the backend's PostgreSQL database. The backend exposes a transcript export mechanism that the build process calls. This could be a direct API call during build or an export-to-file step that runs before the frontend build. Either way, the flow is: backend database → structured transcript data → frontend static pages.

### Backend → GitHub Actions (Rebuild Trigger)
When the backend finalizes a tentti session, it fires a webhook to trigger a GitHub Actions workflow. The workflow rebuilds the frontend static site (which picks up the new transcript via the transcript bridge) and deploys it. This is a one-way fire-and-forget call from the backend.

### Backend → LLM Provider (AI Chat)
The backend communicates with the configured LLM provider through the Vercel AI SDK abstraction. The personality config (from the shared package) and candidate context (from the database/content) are combined into prompts sent to the provider. AI responses are streamed back via SSE to the portal frontend. The specific LLM provider is a configuration choice, not a code dependency.

### Shared Package → All Other Packages
The shared package is the dependency hub. Frontend, backend, and content validation all import types, utilities, and configuration loaders from shared. Changes to shared types propagate to all consumers through TypeScript compilation.

### Claude Code → Content Package (Batch Roast Generation)
Pre-generated roasts are created by a developer running Claude Code manually. Claude Code reads candidate YAML data from the content package, generates roast content, and writes roast YAML files back to the content package. This is a manual, developer-driven process — not automated infrastructure. The output is committed to the repository.

### Portal Package → Backend (Real-Time Chat)
The portal package's chat UI communicates with the backend via HTTP for message sending and SSE for streaming AI responses. Session state (message history, session status) is fetched via standard HTTP requests. The Vercel AI SDK's client-side utilities handle the streaming connection. The portal is built to static assets that the Hono backend serves alongside its API endpoints.

## Failure Modes

### AI Provider Unavailable
If the LLM provider is down or returns errors during a tentti session, the backend should return a clear error to the portal frontend indicating the AI is temporarily unavailable. The session remains active — the candidate can retry later. No messages are persisted for failed exchanges. The portal UI should display a friendly error and allow the candidate to try sending their message again.

### Session Timeout Race Conditions
A candidate could send a message at almost exactly the moment their session times out (1-week response timeout or 1-month hard limit). The timeout enforcement mechanism must check session state atomically — if a message arrives before finalization, it should be accepted and the response timer reset. If the session is already finalized, the message should be rejected with a clear explanation.

### Static Rebuild Failures
If the GitHub Actions rebuild webhook fails or the build itself fails, the public site continues serving the previous static content — no data loss or downtime. The backend should log rebuild trigger failures. Rebuilds can be manually re-triggered. The system should not block on rebuild success — session finalization and transcript export happen regardless of whether the rebuild succeeds.

### Transcript Export During Active Build
If a new tentti session finalizes while a static build is already in progress, the new transcript may not be included in that build. This is acceptable — it will be picked up by the next rebuild. The backend should trigger another rebuild after the current one completes if new content arrived during the build.

### Stub Auth in Production
The stub authentication system is inherently insecure — anyone can impersonate any candidate. This is intentional for MVP development but must never reach a public deployment. The auth abstraction layer should support an environment-based check that prevents the stub provider from loading in production environments.

### Candidate Data Mismatch
Candidate data exists in two places: YAML files (source of truth for the static site) and PostgreSQL (used by the portal). These could drift if YAML is updated without syncing to the database. The backend should have a seeding/sync mechanism that populates the database from the YAML content files, ensuring consistency. The YAML files are the canonical source.

### LLM Generating Inappropriate Content
Despite the system prompt constraining the AI to political position critique only, LLMs can go off-script. The AI personality config should include explicit guardrails (no personal attacks, no references to appearance/family/health, etc.). However, no automated content filtering is implemented in this MVP — the performance art framing and the "candidates signed up voluntarily" principle apply. If egregious content is generated, it can be manually removed from the YAML roasts or the database transcripts before the next rebuild.

### Portal Streaming Connection Drops
If the SSE connection drops while the AI is streaming a response (network issues, browser tab backgrounded, etc.), the partially streamed response should still be persisted on the backend side once the LLM finishes generating it. When the candidate reconnects and resumes their session, they see the complete AI response in their message history. No data is lost — the backend persists after generation completes, independent of the client connection state.

### YAML Content Validation
Malformed YAML files (missing required fields, wrong types, invalid references) could break the static build. The content package should include validation that runs before the build process. Invalid content should fail the build with clear error messages indicating which file and which field is problematic, rather than producing a broken site.
