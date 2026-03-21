import { Hono } from 'hono';
import type { AuthVariables } from './auth/middleware.js';

/**
 * The main Hono application.
 *
 * AuthVariables is declared here so that all route handlers downstream
 * of the auth middleware can access `c.get('auth')` with proper typing.
 */
export const app = new Hono<{ Variables: AuthVariables }>();

app.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * Portal routes will be added here in future steps.
 * Auth middleware is applied to `/portal/*` routes via:
 *
 *   import { createAuthMiddleware, getConfiguredAuthProvider } from './auth/index.js';
 *   const authProvider = getConfiguredAuthProvider();
 *   const portalApp = new Hono<{ Variables: AuthVariables }>();
 *   portalApp.use('*', createAuthMiddleware(authProvider));
 *   app.route('/portal', portalApp);
 */
