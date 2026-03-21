/**
 * Stub authentication provider — development and test use only.
 *
 * Reads the candidate identity from a custom request header or query parameter:
 *   - Header: `x-candidate-slug` (takes priority)
 *   - Query param: `candidate` (fallback when no header is present)
 *
 * Usage during development:
 *   curl -H "x-candidate-slug: sanna-marin" http://localhost:3001/portal/...
 *   # or via query parameter (handy in the browser):
 *   http://localhost:3001/portal/...?candidate=sanna-marin
 *
 * The provider validates that the claimed slug actually exists in the database.
 *
 * SAFETY: This provider refuses to initialize when NODE_ENV is 'production'.
 * The server will fail to start with a clear error rather than serving insecure
 * requests.
 */

import type { AuthContext } from '@vaalitentti/shared';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getCandidateBySlug } from '../../db/dal/candidates.js';
import { AuthError, type AuthProvider } from '../types.js';

/** Header name used to pass the candidate slug in development. */
export const STUB_AUTH_HEADER = 'x-candidate-slug';

/** Query parameter name used as a fallback for the candidate slug. */
export const STUB_AUTH_QUERY_PARAM = 'candidate';

export interface StubAuthProviderOptions {
  /** The Drizzle database instance for candidate lookups. */
  db: NodePgDatabase;
}

/**
 * Create a stub authentication provider.
 *
 * @throws {Error} If NODE_ENV is 'production' — stub auth must never run in production.
 */
export function createStubAuthProvider(options: StubAuthProviderOptions): AuthProvider {
  const env = process.env.NODE_ENV ?? '';

  if (env === 'production') {
    throw new Error(
      'FATAL: Stub authentication provider cannot be used in production. ' +
        'Configure a real authentication provider (e.g. suomi-fi, oauth) ' +
        'or set NODE_ENV to "development" or "test".',
    );
  }

  const { db } = options;

  return {
    name: 'stub',

    async resolve(request: Request): Promise<AuthContext> {
      // 1. Try header first (takes priority)
      let slug = request.headers.get(STUB_AUTH_HEADER);

      // 2. Fall back to query parameter
      if (!slug) {
        const url = new URL(request.url);
        slug = url.searchParams.get(STUB_AUTH_QUERY_PARAM);
      }

      // 3. No identifier provided at all
      if (!slug) {
        throw new AuthError(
          `Missing candidate identifier. Provide the "${STUB_AUTH_HEADER}" header ` +
            `or the "${STUB_AUTH_QUERY_PARAM}" query parameter.`,
        );
      }

      // 4. Look up the candidate in the database
      const candidate = await getCandidateBySlug(db, slug);

      if (!candidate) {
        throw new AuthError(
          `Unknown candidate slug: "${slug}". The identifier does not match any candidate in the database.`,
        );
      }

      // 5. Return the typed AuthContext
      return {
        candidateSlug: candidate.slug,
        providerType: 'stub',
      };
    },
  };
}
