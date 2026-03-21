import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createAuthMiddleware } from './auth/middleware.js';
import type { AuthVariables } from './auth/middleware.js';
import type { AuthProvider } from './auth/types.js';
import { createTenttiRoutes, type TenttiRoutesOptions } from './tentti/routes.js';

export const app = new Hono();

app.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * Mount the authenticated portal routes.
 *
 * Creates a sub-application with auth middleware protecting all routes,
 * then mounts the tentti session routes under `/portal/tentti`.
 *
 * @param authProvider - The authentication provider to use.
 * @param db - The database instance for DAL operations.
 * @param tenttiOptions - Optional configuration for tentti routes (AI service, personality).
 */
export function mountPortalRoutes(
  authProvider: AuthProvider,
  db: NodePgDatabase,
  tenttiOptions?: TenttiRoutesOptions,
): void {
  const portalApp = new Hono<{ Variables: AuthVariables }>();

  // All portal routes require authentication
  portalApp.use('*', createAuthMiddleware(authProvider));

  // Mount tentti session routes under /portal/tentti
  const tenttiRoutes = createTenttiRoutes(db, tenttiOptions);
  portalApp.route('/tentti', tenttiRoutes);

  app.route('/portal', portalApp);
}
