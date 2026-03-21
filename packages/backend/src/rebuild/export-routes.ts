/**
 * Transcript export HTTP route handlers.
 *
 * Protected by a shared build secret — the request must include an
 * `X-Build-Secret` header (or `Authorization: Bearer <secret>`) matching
 * the configured BUILD_SECRET environment variable.
 *
 * These endpoints are used by the frontend build process to fetch
 * finalized tentti transcripts for static site generation.
 */

import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  exportAllTranscripts,
  exportTranscriptByCandidateSlug,
  SessionNotFinalizedError,
} from './transcript-export.js';

/**
 * Create the transcript export routes sub-application.
 *
 * All routes are protected by build secret middleware.
 *
 * @param db - The database instance for DAL operations.
 * @param buildSecret - The shared secret for endpoint protection.
 * @returns A Hono app with all export routes registered.
 */
export function createExportRoutes(
  db: NodePgDatabase,
  buildSecret: string,
): Hono {
  const exportApp = new Hono();

  // Build secret middleware — protects all routes in this sub-application
  exportApp.use('*', async (c, next) => {
    const headerSecret = c.req.header('X-Build-Secret');
    const authHeader = c.req.header('Authorization');

    let providedSecret: string | undefined;

    if (headerSecret) {
      providedSecret = headerSecret;
    } else if (authHeader?.startsWith('Bearer ')) {
      providedSecret = authHeader.slice(7);
    }

    if (!buildSecret || !providedSecret || providedSecret !== buildSecret) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    await next();
  });

  /**
   * GET /transcripts — Export all finalized tentti transcripts.
   *
   * Returns all finalized transcripts with candidate slugs, session metadata,
   * and full message histories. Active sessions are excluded.
   *
   * Success: 200 { transcripts: [...], exportedAt: "..." }
   */
  exportApp.get('/transcripts', async (c) => {
    const result = await exportAllTranscripts(db);
    return c.json(result);
  });

  /**
   * GET /transcripts/:candidateSlug — Export a single candidate's transcript.
   *
   * Returns the transcript for one finalized session.
   *
   * Success: 200 { transcript: {...} }
   * Not found: 404 (no session for candidate)
   * Not finalized: 409 (session exists but is not finalized)
   */
  exportApp.get('/transcripts/:candidateSlug', async (c) => {
    const candidateSlug = c.req.param('candidateSlug');

    try {
      const transcript = await exportTranscriptByCandidateSlug(db, candidateSlug);

      if (!transcript) {
        return c.json({ error: `No session found for candidate "${candidateSlug}".` }, 404);
      }

      return c.json({ transcript });
    } catch (error) {
      if (error instanceof SessionNotFinalizedError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  return exportApp;
}
