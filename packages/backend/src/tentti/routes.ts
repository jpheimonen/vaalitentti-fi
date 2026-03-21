/**
 * Tentti session HTTP route handlers.
 *
 * Thin handlers that extract request parameters, delegate to service
 * functions, and format HTTP responses. No business logic here.
 *
 * All routes are protected by auth middleware — the candidate identity
 * comes from `getAuthContext(c)`.
 */

import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { SupportedLanguage } from '@vaalitentti/shared';
import { SUPPORTED_LANGUAGES } from '@vaalitentti/shared';
import { getAuthContext, type AuthVariables } from '../auth/middleware.js';
import {
  startTentti,
  resumeTentti,
  sendMessage,
  endTentti,
  getSessionStatus,
  SessionAlreadyExistsError,
  NoSessionError,
  SessionFinalizedError,
} from './service.js';
import { InvalidStateTransitionError } from './state-machine.js';

/**
 * Create the tentti routes sub-application.
 *
 * @param db - The database instance for DAL operations.
 * @returns A Hono app with all tentti routes registered.
 */
export function createTenttiRoutes(db: NodePgDatabase): Hono<{ Variables: AuthVariables }> {
  const tentti = new Hono<{ Variables: AuthVariables }>();

  /**
   * POST /start — Create a new tentti session.
   *
   * Request body: { language: SupportedLanguage }
   * Success: 201 { session, initialMessage }
   * Error: 409 if session already exists
   */
  tentti.post('/start', async (c) => {
    const auth = getAuthContext(c);

    let body: { language?: string };
    try {
      const parsed = await c.req.json();
      if (!parsed || typeof parsed !== 'object') {
        return c.json({ error: 'Request body must be a JSON object.' }, 400);
      }
      body = parsed;
    } catch {
      return c.json({ error: 'Invalid JSON in request body.' }, 400);
    }

    const language = body.language;
    if (!language || !isValidLanguage(language)) {
      return c.json(
        {
          error: `Invalid or missing language. Supported languages: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
        },
        400,
      );
    }

    try {
      const result = await startTentti(db, auth.candidateSlug, language as SupportedLanguage);
      return c.json(result, 201);
    } catch (error) {
      if (error instanceof SessionAlreadyExistsError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * GET /resume — Resume an existing tentti session.
   *
   * Success: 200 { session, messages }
   * No session: 200 { session: null }
   */
  tentti.get('/resume', async (c) => {
    const auth = getAuthContext(c);
    const result = await resumeTentti(db, auth.candidateSlug);

    if (!result) {
      return c.json({ session: null, messages: [] });
    }

    return c.json(result);
  });

  /**
   * POST /message — Send a message in the active session.
   *
   * Request body: { content: string }
   * Success: 200 { candidateMessage, aiMessage }
   * Error: 404 if no session, 409 if session finalized
   */
  tentti.post('/message', async (c) => {
    const auth = getAuthContext(c);

    let body: { content?: string };
    try {
      const parsed = await c.req.json();
      if (!parsed || typeof parsed !== 'object') {
        return c.json({ error: 'Request body must be a JSON object.' }, 400);
      }
      body = parsed;
    } catch {
      return c.json({ error: 'Invalid JSON in request body.' }, 400);
    }

    const content = body.content;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return c.json({ error: 'Message content is required and must be a non-empty string.' }, 400);
    }

    try {
      const result = await sendMessage(db, auth.candidateSlug, content.trim());
      return c.json(result);
    } catch (error) {
      if (error instanceof NoSessionError) {
        return c.json({ error: error.message }, 404);
      }
      if (error instanceof SessionFinalizedError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * POST /end — Finalize the active session (candidate-initiated).
   *
   * Success: 200 { session }
   * Error: 404 if no session, 409 if already finalized
   */
  tentti.post('/end', async (c) => {
    const auth = getAuthContext(c);

    try {
      const session = await endTentti(db, auth.candidateSlug);
      return c.json({ session });
    } catch (error) {
      if (error instanceof NoSessionError) {
        return c.json({ error: error.message }, 404);
      }
      if (error instanceof SessionFinalizedError) {
        return c.json({ error: error.message }, 409);
      }
      if (error instanceof InvalidStateTransitionError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * GET /status — Get lightweight session status.
   *
   * Success: 200 { status: SessionStatusResult }
   * No session: 200 { status: null }
   */
  tentti.get('/status', async (c) => {
    const auth = getAuthContext(c);
    const status = await getSessionStatus(db, auth.candidateSlug);

    return c.json({ status });
  });

  return tentti;
}

/**
 * Check if a language code is a supported language.
 */
function isValidLanguage(language: string): boolean {
  return language in SUPPORTED_LANGUAGES;
}
