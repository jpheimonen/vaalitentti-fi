import { Hono } from 'hono';

export const app = new Hono();

app.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * Portal routes requiring authentication will be mounted here in future steps.
 * Only the portal sub-app carries the AuthVariables type — the root app stays
 * untyped so unauthenticated routes (like /health) don't get a false auth type.
 *
 * Example wiring (step 008+):
 *
 *   import { createAuthMiddleware, getConfiguredAuthProvider } from './auth/index.js';
 *   import type { AuthVariables } from './auth/middleware.js';
 *   const authProvider = getConfiguredAuthProvider();
 *   const portalApp = new Hono<{ Variables: AuthVariables }>();
 *   portalApp.use('*', createAuthMiddleware(authProvider));
 *   app.route('/portal', portalApp);
 */
