import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { serveStatic } from '@hono/node-server/serve-static';
import { createAuthMiddleware } from './auth/middleware.js';
import type { AuthVariables } from './auth/middleware.js';
import type { AuthProvider } from './auth/types.js';
import { createTenttiRoutes, type TenttiRoutesOptions } from './tentti/routes.js';
import { createExportRoutes } from './rebuild/export-routes.js';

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

/**
 * Mount the build-time export routes.
 *
 * These routes are protected by a shared build secret (not auth middleware).
 * Used by the frontend build process to fetch finalized transcripts.
 *
 * @param db - The database instance for DAL operations.
 * @param buildSecret - The shared secret for endpoint protection.
 */
export function mountExportRoutes(db: NodePgDatabase, buildSecret: string): void {
  const exportRoutes = createExportRoutes(db, buildSecret);
  app.route('/build', exportRoutes);
}

/**
 * Mount static file serving for the portal SPA.
 *
 * Serves the portal's built assets (HTML, JS, CSS) from the portal
 * package's dist/ directory. Must be called AFTER mounting API routes
 * so that /portal/tentti/* requests hit the API, not the static server.
 *
 * In production, this serves the pre-built portal assets directly.
 * In development, the portal runs via Vite's dev server with proxy.
 */
export function mountPortalStaticAssets(): void {
  // Serve static assets (JS, CSS, images) from portal dist
  app.use(
    '/assets/*',
    serveStatic({
      root: '../../packages/portal/dist',
    }),
  );

  // Serve the SPA index.html for all unmatched routes (SPA fallback)
  // This must be after all API routes to avoid catching API requests.
  app.get(
    '*',
    serveStatic({
      root: '../../packages/portal/dist',
      path: '/index.html',
    }),
  );
}
