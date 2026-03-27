# Testing Plan

## Unit Tests

### Shared Package

- [ ] YAML content loader correctly parses a valid candidate YAML file into a typed candidate object with all expected fields populated
- [ ] YAML content loader correctly parses a valid roast YAML file into a typed roast object
- [ ] YAML content loader correctly parses a valid party YAML file including the party roast
- [ ] YAML content loader correctly parses constituency reference data
- [ ] YAML content loader throws a clear error when a required field is missing from a candidate file
- [ ] YAML content loader throws a clear error when a field has the wrong type
- [ ] YAML content loader throws a clear error when a YAML file is malformed (invalid syntax)
- [ ] AI personality config loader reads a personality YAML file and produces a valid config object
- [ ] AI personality config loader throws a clear error when personality config is missing or malformed
- [ ] AI personality config loader supports loading different personality files (swappable stance)
- [ ] i18n string lookup returns the English string for a known translation key
- [ ] i18n string lookup returns a fallback or key identifier for an unknown translation key
- [ ] i18n locale resolution correctly identifies the requested locale and falls back to English when unavailable
- [ ] Session state constants include all expected states: active, finalized-by-candidate, timed-out-response, timed-out-hard-limit

### Backend — Authentication

- [ ] Stub auth middleware resolves a candidate identity from the dev header/parameter
- [ ] Stub auth middleware returns an error when no identity is provided in the request
- [ ] Stub auth middleware correctly resolves different candidate identities from different requests
- [ ] Auth abstraction interface can be satisfied by the stub implementation (verifies the interface contract is complete)
- [ ] Stub auth provider refuses to load when the environment is set to production

### Backend — Tentti Session Management

- [ ] Starting a tentti for a candidate with no existing session creates a new session in the active state
- [ ] Starting a tentti for a candidate who already has a session returns an error indicating one session per candidate
- [ ] Resuming a tentti returns the full message history in chronological order
- [ ] Resuming a tentti for a finalized session returns the session with its finalized status and all messages but does not allow new messages
- [ ] Sending a message to an active session persists the candidate's message and returns a streamed AI response
- [ ] Sending a message to a finalized session is rejected with a clear error
- [ ] Sending a message resets the per-response timeout timer for the session
- [ ] Ending a tentti transitions the session state to finalized-by-candidate
- [ ] Ending a tentti that is already finalized returns an appropriate status (idempotent or error)
- [ ] Getting session status for an active session returns the correct state, message count, and time information
- [ ] Getting session status for a candidate with no session returns a clear indicator that no session exists

### Backend — Session Timeout Enforcement

- [ ] A session where the candidate has not responded for more than one week is detected and finalized with the timed-out-response state
- [ ] A session that has been open for more than one month is detected and finalized with the timed-out-hard-limit state
- [ ] A session where the candidate responded within the week is not timed out
- [ ] An active session where the candidate recently responded is not timed out
- [ ] When a session is finalized by timeout, the transcript publication and rebuild trigger are initiated

### Backend — AI Chat Integration

- [ ] The system prompt is correctly constructed by combining the personality config with the specific candidate's vaalikone data and metadata
- [ ] The candidate's chosen language is included in the system prompt
- [ ] When the LLM provider returns an error, the backend returns a clear error response and does not persist any messages for that exchange
- [ ] When the LLM provider streams a response successfully, the complete AI message is persisted to the database after streaming completes
- [ ] The AI response is persisted even if the client SSE connection drops mid-stream

### Backend — Transcript Publication

- [ ] When a session is finalized, the transcript export includes all messages in chronological order with roles and timestamps
- [ ] The rebuild trigger fires a webhook call after session finalization
- [ ] If the webhook call fails, the failure is logged but session finalization is not rolled back
- [ ] The transcript export endpoint returns all finalized transcripts in a structured format
- [ ] The transcript export endpoint does not include transcripts from active sessions — only finalized ones

### Backend — Database Access Layer

- [ ] Candidate records can be created and retrieved by ID
- [ ] Tentti session records can be created, updated (state transitions), and retrieved by candidate ID
- [ ] Chat message records can be created and retrieved by session ID in chronological order
- [ ] The database seeding mechanism populates candidate records from YAML content files
- [ ] The database seeding mechanism updates existing records when YAML content changes rather than creating duplicates

### Frontend — Content Loading and Page Generation

- [ ] The build process reads all candidate YAML files from the content package and produces a candidate page for each
- [ ] The build process reads all party YAML files and produces a party page for each
- [ ] The build process reads all constituency data and produces a constituency page for each
- [ ] A candidate page includes the roast content when a roast YAML file exists for that candidate
- [ ] A candidate page includes the tentti transcript when a finalized transcript exists for that candidate
- [ ] A candidate page renders correctly when only a roast exists (no transcript)
- [ ] A party page includes the party roast and lists all party candidates
- [ ] The front page includes featured candidates ranked by the basic scoring algorithm

### Frontend — Search

- [ ] A search index is generated at build time containing all candidate names, parties, and constituencies
- [ ] Client-side search returns matching candidates when searching by full name
- [ ] Client-side search returns matching candidates when searching by partial name
- [ ] Client-side search results can be filtered by party
- [ ] Client-side search results can be filtered by constituency
- [ ] Client-side search returns an empty result set for queries matching no candidates

### Frontend — UI Components

- [ ] The joke translate button displays the humorous roast message when clicked
- [ ] The joke translate button does not display the message before being clicked
- [ ] All user-facing text in UI components is sourced from the i18n system, not hardcoded strings

## Integration Tests

### Tentti Session Full Lifecycle

- [ ] A candidate authenticates via stub auth, starts a tentti, receives the AI's opening message, sends a response, receives the AI's follow-up, ends the session, and the session transitions to finalized state with all messages persisted in order
- [ ] A candidate starts a tentti, sends a message, closes the connection, reconnects, resumes the session, sees their full message history, and can continue the conversation
- [ ] A candidate starts a tentti and does not respond. After the one-week timeout is enforced, the session is finalized with the timed-out-response state and the transcript becomes available for export

### Content Pipeline

- [ ] YAML candidate data files, roast files, and party files in the content package pass validation and are successfully loaded by the shared content utilities
- [ ] The backend database seeding mechanism reads YAML content files and populates the database with matching candidate records
- [ ] The transcript export endpoint returns data that the frontend build process can consume to generate static transcript pages

### Auth Abstraction

- [ ] The stub auth provider satisfies the same interface that a real auth provider would implement, verified by substituting a mock "real" provider and confirming all route handlers work without modification

## Browser/E2E Tests (Playwright)

### Public Site Navigation

- [ ] Loading the front page displays featured candidate roasts with the brutalist design aesthetic
- [ ] Clicking a candidate on the front page navigates to that candidate's dedicated page
- [ ] The candidate page displays the roast content and candidate metadata
- [ ] The candidate page displays the tentti transcript section when the candidate has a finalized session
- [ ] The candidate page does not display a transcript section when the candidate has no tentti session
- [ ] Navigating to a party page displays the party roast and a list of party candidates
- [ ] Navigating to a constituency page lists all candidates in that constituency
- [ ] Using the search field and typing a candidate name shows matching results
- [ ] Filtering search results by party narrows the results to candidates from that party
- [ ] Filtering search results by constituency narrows the results to candidates from that constituency
- [ ] Clicking the joke translate button displays the humorous roast message

### Candidate Portal

- [ ] Loading the portal with stub auth credentials shows the tentti interface for the identified candidate
- [ ] A candidate with no existing session sees an option to start their tentti
- [ ] Starting a tentti displays the AI's opening message streaming in real-time
- [ ] Typing a message and submitting it sends the message and displays the AI's streamed response
- [ ] The chat history persists across page reloads — refreshing the portal shows all previous messages
- [ ] A candidate whose session is finalized sees their complete transcript but cannot send new messages
- [ ] The candidate can select their preferred language before starting the tentti

### Cross-System Flow

- [ ] After a candidate completes a tentti session in the portal, a subsequent frontend build produces a candidate page that includes the transcript content alongside the roast

## Manual Testing

**None** — all verification must be automated.
