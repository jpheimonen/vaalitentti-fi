/**
 * Tests for the Hono auth middleware.
 *
 * Covers:
 * - Attaching AuthContext to the request context on successful auth
 * - Returning 401 when authentication fails
 * - Route handlers can access the AuthContext downstream
 * - Non-AuthError exceptions propagate (not swallowed)
 */

import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import type { AuthContext } from '@vaalitentti/shared';
import { createAuthMiddleware, getAuthContext, type AuthVariables } from '../middleware.js';
import { AuthError, type AuthProvider } from '../types.js';

/** Create a provider that always succeeds with the given auth context. */
function makeSuccessProvider(authContext: AuthContext): AuthProvider {
  return {
    name: 'test-success',
    async resolve(): Promise<AuthContext> {
      return authContext;
    },
  };
}

/** Create a provider that always throws an AuthError. */
function makeFailProvider(message: string): AuthProvider {
  return {
    name: 'test-fail',
    async resolve(): Promise<AuthContext> {
      throw new AuthError(message);
    },
  };
}

/** Create a provider that throws a generic error (not AuthError). */
function makeErrorProvider(message: string): AuthProvider {
  return {
    name: 'test-error',
    async resolve(): Promise<AuthContext> {
      throw new Error(message);
    },
  };
}

describe('createAuthMiddleware', () => {
  it('attaches AuthContext to the request context on successful authentication', async () => {
    const expectedAuth: AuthContext = {
      candidateSlug: 'sanna-marin',
      providerType: 'stub',
    };

    const app = new Hono<{ Variables: AuthVariables }>();
    app.use('*', createAuthMiddleware(makeSuccessProvider(expectedAuth)));
    app.get('/test', (c) => {
      const auth = c.get('auth');
      return c.json(auth);
    });

    const res = await app.request('/test');
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toEqual(expectedAuth);
  });

  it('returns 401 when authentication fails with AuthError', async () => {
    const app = new Hono<{ Variables: AuthVariables }>();
    app.use('*', createAuthMiddleware(makeFailProvider('No credentials provided')));
    app.get('/test', (c) => c.json({ reached: true }));

    const res = await app.request('/test');
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body).toEqual({ error: 'No credentials provided' });
  });

  it('does not proceed to the route handler when authentication fails', async () => {
    let handlerCalled = false;

    const app = new Hono<{ Variables: AuthVariables }>();
    app.use('*', createAuthMiddleware(makeFailProvider('Unauthorized')));
    app.get('/test', (c) => {
      handlerCalled = true;
      return c.json({ reached: true });
    });

    await app.request('/test');
    expect(handlerCalled).toBe(false);
  });

  it('route handlers can access AuthContext via getAuthContext helper', async () => {
    const expectedAuth: AuthContext = {
      candidateSlug: 'petteri-orpo',
      providerType: 'stub',
    };

    const app = new Hono<{ Variables: AuthVariables }>();
    app.use('*', createAuthMiddleware(makeSuccessProvider(expectedAuth)));
    app.get('/test', (c) => {
      const auth = getAuthContext(c);
      return c.json({ slug: auth.candidateSlug, provider: auth.providerType });
    });

    const res = await app.request('/test');
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toEqual({
      slug: 'petteri-orpo',
      provider: 'stub',
    });
  });

  it('propagates non-AuthError exceptions', async () => {
    const app = new Hono<{ Variables: AuthVariables }>();
    app.use('*', createAuthMiddleware(makeErrorProvider('Database connection failed')));
    app.get('/test', (c) => c.json({ reached: true }));

    // Hono will catch the error and return 500
    const res = await app.request('/test');
    expect(res.status).toBe(500);
  });

  it('works with different providers without any middleware changes', async () => {
    const authA: AuthContext = { candidateSlug: 'a', providerType: 'suomi-fi' };
    const authB: AuthContext = { candidateSlug: 'b', providerType: 'oauth' };

    // Same middleware factory, different providers
    const appA = new Hono<{ Variables: AuthVariables }>();
    appA.use('*', createAuthMiddleware(makeSuccessProvider(authA)));
    appA.get('/test', (c) => c.json(c.get('auth')));

    const appB = new Hono<{ Variables: AuthVariables }>();
    appB.use('*', createAuthMiddleware(makeSuccessProvider(authB)));
    appB.get('/test', (c) => c.json(c.get('auth')));

    const resA = await appA.request('/test');
    const resB = await appB.request('/test');

    expect(await resA.json()).toEqual(authA);
    expect(await resB.json()).toEqual(authB);
  });
});
