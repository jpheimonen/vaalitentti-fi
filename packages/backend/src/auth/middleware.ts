/**
 * Hono authentication middleware.
 *
 * Runs the configured auth provider against each incoming request.
 * On success, attaches the AuthContext to Hono's request context so
 * downstream route handlers can access it via `c.get('auth')`.
 * On failure, returns a 401 Unauthorized response.
 */

import type { Context, MiddlewareHandler } from 'hono';
import type { AuthContext } from '@vaalitentti/shared';
import { AuthError, type AuthProvider } from './types.js';

/**
 * Hono context variables injected by the auth middleware.
 * Use this type to augment the Hono app's variable bindings.
 *
 * Example:
 * ```ts
 * const app = new Hono<{ Variables: AuthVariables }>();
 * ```
 */
export type AuthVariables = {
  auth: AuthContext;
};

/**
 * Retrieve the AuthContext from a Hono context.
 *
 * Convenience function for route handlers:
 * ```ts
 * app.get('/portal/me', (c) => {
 *   const auth = getAuthContext(c);
 *   return c.json({ candidate: auth.candidateSlug });
 * });
 * ```
 */
export function getAuthContext(c: Context): AuthContext {
  return c.get('auth') as AuthContext;
}

/**
 * Create a Hono middleware that authenticates requests using the given provider.
 *
 * @param provider - The auth provider to use for resolving identities.
 * @returns A Hono middleware handler.
 */
export function createAuthMiddleware(provider: AuthProvider): MiddlewareHandler {
  return async (c, next) => {
    try {
      const authContext = await provider.resolve(c.req.raw);
      c.set('auth', authContext);
      await next();
    } catch (error) {
      if (error instanceof AuthError) {
        return c.json({ error: error.message }, 401);
      }
      // Re-throw unexpected errors so they bubble up to the global error handler
      throw error;
    }
  };
}
