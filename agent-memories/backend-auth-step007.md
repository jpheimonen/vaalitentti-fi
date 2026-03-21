# Step 007 — Backend Authentication Abstraction and Stub Provider

## Architecture

- Auth module lives at `packages/backend/src/auth/`
- Clean abstraction: `AuthProvider` interface → stub implementation → Hono middleware → registry/config
- Nothing outside the auth layer knows it's a stub

## Key Files

- `src/auth/types.ts` — `AuthProvider` interface + `AuthError` class
- `src/auth/providers/stub.ts` — Dev-only stub provider (`createStubAuthProvider()`)
- `src/auth/middleware.ts` — `createAuthMiddleware()`, `getAuthContext()`, `AuthVariables` type
- `src/auth/config.ts` — Provider registry: `registerAuthProvider()`, `getConfiguredAuthProvider()`
- `src/auth/index.ts` — Public re-exports

## Stub Provider

- Reads `x-candidate-slug` header (priority) or `candidate` query param (fallback)
- Validates candidate exists in DB via `getCandidateBySlug()`
- Returns `AuthContext` with `providerType: 'stub'`
- **Production safety**: Throws at creation time if `NODE_ENV === 'production'`

## Hono Middleware

- `createAuthMiddleware(provider)` returns a Hono `MiddlewareHandler`
- Sets `c.set('auth', authContext)` on success
- Returns `401 { error: message }` on `AuthError`
- Re-throws non-AuthError exceptions
- App uses `AuthVariables` type for typed `c.get('auth')` access

## Provider Registry

- `AUTH_PROVIDER` env var selects active provider (defaults to `'stub'`)
- New providers: implement `AuthProvider`, call `registerAuthProvider()`, done
- Server fails to start if configured provider not registered

## Tests (26 tests across 3 files)

- `src/auth/__tests__/stub-provider.test.ts` — 11 tests (header, query param, errors, production guard)
- `src/auth/__tests__/config.test.ts` — 9 tests (registry, config selection, error cases)
- `src/auth/__tests__/middleware.test.ts` — 6 tests (success, 401, handler isolation, getAuthContext)
- Tests use `getTestDb()` from existing test helpers (port 5434 Docker container)
