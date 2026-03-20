# AI Spec Review

## Overall Assessment
Strong specs overall — comprehensive, well-ordered, and mostly unambiguous. There are a few critical structural issues that will cause the builder to either guess or build the wrong thing, centered around the portal frontend's location in the monorepo and two oversized steps.

## Critical Issues

### 1. Portal frontend has no home in the monorepo
The monorepo defines four packages: `frontend`, `backend`, `shared`, `content`. The portal frontend (step 016) is a substantial React SPA with SSE streaming, routing, state management, and multiple screens. But there is no package for it. Step 016 says "can be implemented as a React SPA served by the Hono backend, or as a small set of pages rendered server-side by Hono" — this leaves an architectural decision to the builder that should be made in the spec.

This affects multiple steps:
- **Step 001**: Should there be a 5th `portal` package? If the portal React code lives in the `backend` package, that violates the "small focused files, single responsibility" constraint.
- **Step 016**: The builder doesn't know where to put files or what build tooling to configure.
- **Step 017**: CI/CD doesn't know how to build/test the portal frontend.
- **Step 001**: Vercel AI SDK client-side utilities are needed for the portal but only installed in `backend`. If the portal is a separate package, it needs its own React/Vercel AI SDK dependencies.

**Fix**: Decide where the portal frontend lives. Either add a `portal` package to the monorepo (cleanest), or explicitly state it's embedded in the `backend` package and explain the file organization. Update step 001 to scaffold it.

### 2. Step 016 is far too large for a single step
Step 016 delivers an entire frontend application in one step: portal shell/routing, developer auth integration, start tentti screen, live chat screen with real-time SSE streaming, completed tentti screen, pause/resume behavior, and loading states. This is likely 15-20+ files with complex streaming logic.

**Fix**: Split into at least 2 steps:
- 016a: Portal shell, routing, auth integration, start screen, completed screen (static/simpler screens)
- 016b: Live chat screen with SSE streaming, input state management, error handling, connection resilience

### 3. Step 017 is too large
Combines CI/CD pipeline setup AND comprehensive Playwright E2E tests (16+ test scenarios across public site, portal, and cross-system). These are loosely related but independently large chunks of work.

**Fix**: Split into:
- 017a: GitHub Actions CI/CD workflows (build/test pipeline + webhook rebuild workflow)
- 017b: Playwright E2E test setup and test files

### 4. "Paused" session state has no entry mechanism
Step 002 defines a `paused` state. Step 008 says "Active -> Paused: implicit when the candidate disconnects (not an explicit endpoint, but the state can be set)." Step 016 says "When the candidate navigates away from the portal or closes the browser, nothing special happens on the frontend." There is no heartbeat, no disconnect detection, and no endpoint that sets the paused state. Sessions will be created as `active` and stay `active` until finalized.

Yet the timeout logic in step 010 queries for both `active` and `paused` sessions. A state that can never be entered creates dead code and confusion for the builder.

**Fix**: Either (a) define a concrete mechanism to enter the paused state (e.g., the resume endpoint sets it to active on resume, meaning it must have been set to paused by some trigger), or (b) remove the paused state entirely — sessions stay active until finalized, which is functionally equivalent since the timeout logic already handles idle active sessions.

### 5. Content package described as "data-only" but step 005 adds code
Architecture.md line 17: "A data-only package containing no executable code — just YAML files and a schema for validating them." Step 005 delivers: "A runnable script in the content package that loads all candidate, party, constituency, and roast YAML files." This is a contradiction.

**Fix**: Either update architecture.md to acknowledge the validation script, or move the validation script to the shared package (which already has the loaders and validation logic).

## Suggestions

### Step 013: Remove "optional" qualifier
Step 013 mentions "Previous/next candidate navigation within the same constituency (optional, but useful for browsing)." An autonomous builder doesn't know what to do with "optional" — it might skip it or implement it. Either make it a requirement or remove it.

### Step 005: Subjective acceptance criterion
"Roast content reads as plausible AI-generated political commentary — aggressive, provocative, focused on political positions" is not automatable. The builder generating 10+ mock roast texts will spend significant token budget on this, and there's no objective pass/fail criterion. Consider replacing with structural criteria: "Roast content is at least 200 words long and mentions at least one specific vaalikone topic."

### Step 009: Fictional model names
"GPT-5.4, Claude Opus 4.6, Gemini Pro 3.1" are not real model identifiers. An autonomous builder might try to use these exact strings. Rephrase to "various providers like OpenAI, Anthropic, and Google" without fake version numbers.

### Step 012: Subjective design criteria
Several acceptance criteria in step 012 are inherently subjective ("brutalist/punk color palette," "bold, oversized headings," "industrial or monospace body font"). This is unavoidable for design work but worth noting. The builder will make its best interpretation. Consider adding one concrete constraint like "base font size >= 18px" or "primary background color is #000000 or near-black" to anchor the aesthetic.

### Frontend build-time transcript fetch needs error handling spec
Step 013 says "If the backend is unavailable, the build proceeds without transcripts." This is good, but the mechanism isn't specified. Does it catch a connection error? Does it check for an empty response? Does it use an environment variable to skip the fetch entirely? The builder needs to know how to implement this graceful degradation.

### Zustand dependency may not be needed
Step 001 installs Zustand in the frontend package, but the only use is the search state in step 015. Search state (query string, selected filters, computed results) is simple enough for React's built-in useState. Zustand adds a dependency for minimal benefit. Not a blocker, but worth reconsidering.

### Step 010 timeout scheduling interval
Step 010 says the timeout check should run "on a regular interval" and be "configurable." But it doesn't suggest a default interval. The builder might choose 1 second (wasteful) or 1 hour (too coarse). Suggest a default like "every 5 minutes."

## Per-File Notes

### requirements.md
No issues. Comprehensive, well-structured, with clear success criteria, constraints, and non-goals.

### architecture.md
- The "content package has no executable code" statement contradicts step 005. See Critical Issue #5.
- The portal frontend is not accounted for in the component architecture. See Critical Issue #1.
- The "paused" session state is listed as a valid state but has no defined entry mechanism. See Critical Issue #4.
- Architecture says the portal uses "Vercel AI SDK's client-side utilities" but doesn't specify where the portal frontend code lives or how it accesses these utilities.

### testing.md
- Well-structured with clear test categories (unit, integration, E2E).
- The E2E test "Loading the front page displays featured candidate roasts with the brutalist design aesthetic" is subjective — what does "brutalist design aesthetic" mean to an assertion? The test can verify elements exist but not aesthetic quality.
- The cross-system E2E test (portal tentti -> frontend rebuild -> transcript appears) is ambitious and well-defined. Good.
- All test items have corresponding acceptance criteria in the step files. Good coverage mapping.

### overview.md
- Clear, well-organized step table with accurate descriptions.
- Does not reflect the portal frontend's missing package — the overview should mention 5 packages if a portal package is added.
- Step 016 and 017 descriptions understate their scope. See Critical Issues #2 and #3.

### 001.md
- Solid scaffolding step. Clear deliverables.
- Missing: the portal frontend package (if a 5th package is added, step 001 must scaffold it).
- Zustand is installed as a frontend dependency. If the portal is a separate package, it also needs Zustand (or whatever state management it uses).
- No YAML parsing library mentioned — this is fine, step 003 can add its own dependency.

### 002.md
- Clean, well-structured type definitions with good detail on fields.
- The `paused` session state is defined here but never concretely used. See Critical Issue #4.
- The acceptance criterion "All types are organized into small, focused files — no single file defines more than one top-level domain entity" is good and specific.

### 003.md
- Strong step with clear validation error reporting requirements.
- Test fixtures for loaders are well-specified.
- Good separation of cross-reference validation as a standalone utility.
- No issues.

### 004.md
- Combines two unrelated systems (AI personality config and i18n). Not ideal but both are in the shared package and are needed early, so the grouping is pragmatic.
- "English strings are defined for all namespaces: common, front page, candidate page, party page, constituency page, search, translate button joke, portal, and errors" — this is a LOT of strings to define before any UI exists. The builder will have to invent strings for UI that hasn't been designed yet. These strings will inevitably change when the actual UI is built in steps 012-016. Consider defining only the string keys/infrastructure here and populating strings in the steps that build the UI.
- The joke translate message "vittu etko sa oikeesti osaa englantia" style is described but the actual content is left to the builder. This is fine.

### 005.md
- At least 20 candidate YAML files with realistic Finnish political data is a massive content generation task. The builder will spend significant effort here.
- "Roast content reads as plausible AI-generated political commentary" — subjective, not automatable. See Suggestions.
- Good that the validation script is specified as a Turborepo task.
- Contradicts architecture.md's "data-only" description of the content package. See Critical Issue #5.

### 006.md
- Well-specified database schema with clear constraints (unique slug, one-session-per-candidate).
- Good that it specifies upsert behavior for the seeding mechanism.
- Test utilities section is good — providing test helpers for setup/teardown.
- No issues.

### 007.md
- Excellent step. The abstraction-first approach is clearly articulated.
- The production safety guard specification is specific and testable.
- "A new auth provider can be added by implementing the interface and registering it — no changes to middleware, route handlers, or business logic are required" is a good testable acceptance criterion.
- No issues.

### 008.md
- Strong step with clear endpoint specifications and state transition logic.
- Good that AI is explicitly stubbed/mocked in this step.
- The "paused" state is referenced in state transitions but no mechanism enters it. See Critical Issue #4.
- "Route handlers are thin — they delegate to business logic functions and data access, containing no direct database calls or complex logic" is a good architectural constraint but hard to verify with an automated test. It's more of a code review criterion.

### 009.md
- Clear separation from step 008.
- Good that connection drop resilience is explicitly specified.
- The error handling section (provider unavailable, rate limiting, content filtering, malformed response) is well-differentiated.
- "The prompt construction must be deterministic given the same inputs" — good testability constraint.
- No issues.

### 010.md
- Race condition handling is explicitly and thoroughly specified. Well done.
- The two-phase check (detect -> verify -> finalize) is clearly described.
- Missing: default timeout check interval (see Suggestions).
- Good that timeout durations are configurable for testing.

### 011.md
- Clear bridge between dynamic and static worlds.
- The transcript export protection is vague: "The exact protection mechanism is implementation-flexible, but it must not be openly accessible." This leaves too much to the builder. Suggest specifying at least one concrete mechanism (e.g., a shared secret in a header).
- Good that the rebuild trigger has an enable/disable flag for development.

### 012.md
- Design system work is inherently subjective. The spec gives good direction but acceptance criteria like "brutalist/punk color palette" and "industrial or monospace body font" can't be objectively verified.
- The deliverables are well-structured: theme, layout, individual components, empty states.
- The translate button is specified as "visual only in this step — the actual behavior comes in step 015" which is clear.

### 013.md
- Thorough candidate page specification with clear handling of all content combinations (roast only, transcript only, both, neither).
- "Previous/next candidate navigation within the same constituency (optional)" — remove the "optional" qualifier. See Suggestions.
- Good that the build handles missing backend gracefully.

### 014.md
- Well-structured with clear URL patterns and content hierarchy.
- The front page ranking logic is well-specified as a separate testable function.
- "The algorithm is intentionally basic — sophisticated ranking is a future iteration" — good framing.
- No issues.

### 015.md
- Good specification of client-side search with build-time index.
- The Zustand usage is clearly defined.
- The joke translate button behavior is well-specified (display, dismiss, re-click).
- "No debounce needed for the mock data scale, but the architecture should not preclude adding debounce for larger datasets later" — pragmatic.
- No issues.

### 016.md
- Far too large for a single step. See Critical Issue #2.
- "The implementation approach is flexible" (SPA vs server-rendered) is a critical ambiguity. The builder needs a concrete decision. See Critical Issue #1.
- The deliverables are individually well-specified, but there are too many of them for one step.
- "Loading states should be on-brand — not generic spinners but something that fits the brutalist aesthetic" is subjective.
- The developer auth integration section is well-specified for the stub auth scenario.

### 017.md
- Too large. See Critical Issue #3.
- The E2E test environment setup is well-specified (mock LLM, test DB, stub auth).
- The cross-system test (portal -> rebuild -> public site) is ambitious and may be fragile in CI. Consider marking it as a separate, potentially flaky test.
- "The rebuild workflow is idempotent — multiple rapid triggers don't cause failures" is a good requirement but hard to test in CI.
- The deploy step "can be a placeholder" — clear and pragmatic.
