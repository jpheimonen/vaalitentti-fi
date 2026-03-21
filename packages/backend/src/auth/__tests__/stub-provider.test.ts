/**
 * Tests for the stub authentication provider.
 *
 * Covers:
 * - Resolving candidate identity from header
 * - Resolving candidate identity from query parameter
 * - Header takes priority over query parameter
 * - Error when no identifier is provided
 * - Error when identifier doesn't match a candidate in the database
 * - Resolving different candidates from different requests
 * - Production safety guard
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
} from '../../db/__tests__/test-helpers.js';
import {
  createStubAuthProvider,
  STUB_AUTH_HEADER,
  STUB_AUTH_QUERY_PARAM,
} from '../providers/stub.js';
import { AuthError } from '../types.js';

let db: NodePgDatabase;

beforeAll(async () => {
  const conn = await getTestDb();
  db = conn.db;
});

beforeEach(async () => {
  await cleanTestData(db);
});

afterAll(async () => {
  await closeTestDb();
});

describe('createStubAuthProvider', () => {
  describe('production safety guard', () => {
    it('throws when NODE_ENV is production', () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'production';
        expect(() => createStubAuthProvider({ db })).toThrow(
          'Stub authentication provider cannot be used in production',
        );
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it('allows initialization when NODE_ENV is development', () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'development';
        const provider = createStubAuthProvider({ db });
        expect(provider.name).toBe('stub');
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it('allows initialization when NODE_ENV is test', () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'test';
        const provider = createStubAuthProvider({ db });
        expect(provider.name).toBe('stub');
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it('allows initialization when NODE_ENV is not set', () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        delete process.env.NODE_ENV;
        const provider = createStubAuthProvider({ db });
        expect(provider.name).toBe('stub');
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe('resolve', () => {
    it('resolves a candidate from the request header', async () => {
      await insertTestCandidate(db, { slug: 'sanna-marin', firstName: 'Sanna', lastName: 'Marin' });
      const provider = createStubAuthProvider({ db });

      const request = new Request('http://localhost/portal/session', {
        headers: { [STUB_AUTH_HEADER]: 'sanna-marin' },
      });

      const authContext = await provider.resolve(request);
      expect(authContext).toEqual({
        candidateSlug: 'sanna-marin',
        providerType: 'stub',
      });
    });

    it('resolves a candidate from a query parameter when no header is present', async () => {
      await insertTestCandidate(db, {
        slug: 'petteri-orpo',
        firstName: 'Petteri',
        lastName: 'Orpo',
      });
      const provider = createStubAuthProvider({ db });

      const request = new Request(
        `http://localhost/portal/session?${STUB_AUTH_QUERY_PARAM}=petteri-orpo`,
      );

      const authContext = await provider.resolve(request);
      expect(authContext).toEqual({
        candidateSlug: 'petteri-orpo',
        providerType: 'stub',
      });
    });

    it('header takes priority over query parameter', async () => {
      await insertTestCandidate(db, {
        slug: 'from-header',
        firstName: 'Header',
        lastName: 'Candidate',
      });
      await insertTestCandidate(db, {
        slug: 'from-query',
        firstName: 'Query',
        lastName: 'Candidate',
      });
      const provider = createStubAuthProvider({ db });

      const request = new Request(
        `http://localhost/portal/session?${STUB_AUTH_QUERY_PARAM}=from-query`,
        { headers: { [STUB_AUTH_HEADER]: 'from-header' } },
      );

      const authContext = await provider.resolve(request);
      expect(authContext.candidateSlug).toBe('from-header');
    });

    it('throws AuthError when no identifier is provided in the request', async () => {
      const provider = createStubAuthProvider({ db });

      const request = new Request('http://localhost/portal/session');

      await expect(provider.resolve(request)).rejects.toThrow(AuthError);
      await expect(provider.resolve(request)).rejects.toThrow('Missing candidate identifier');
    });

    it('throws AuthError when the identifier does not match any candidate', async () => {
      const provider = createStubAuthProvider({ db });

      const request = new Request('http://localhost/portal/session', {
        headers: { [STUB_AUTH_HEADER]: 'nonexistent-candidate' },
      });

      await expect(provider.resolve(request)).rejects.toThrow(AuthError);
      await expect(provider.resolve(request)).rejects.toThrow(
        'Unknown candidate slug: "nonexistent-candidate"',
      );
    });

    it('resolves different candidate identities from different requests', async () => {
      await insertTestCandidate(db, { slug: 'candidate-a', firstName: 'Alice', lastName: 'A' });
      await insertTestCandidate(db, { slug: 'candidate-b', firstName: 'Bob', lastName: 'B' });
      const provider = createStubAuthProvider({ db });

      const requestA = new Request('http://localhost/portal/session', {
        headers: { [STUB_AUTH_HEADER]: 'candidate-a' },
      });
      const requestB = new Request('http://localhost/portal/session', {
        headers: { [STUB_AUTH_HEADER]: 'candidate-b' },
      });

      const authA = await provider.resolve(requestA);
      const authB = await provider.resolve(requestB);

      expect(authA.candidateSlug).toBe('candidate-a');
      expect(authB.candidateSlug).toBe('candidate-b');
      expect(authA.providerType).toBe('stub');
      expect(authB.providerType).toBe('stub');
    });

    it('returns AuthContext with providerType "stub"', async () => {
      await insertTestCandidate(db, { slug: 'test-slug', firstName: 'Test', lastName: 'User' });
      const provider = createStubAuthProvider({ db });

      const request = new Request('http://localhost/portal/session', {
        headers: { [STUB_AUTH_HEADER]: 'test-slug' },
      });

      const authContext = await provider.resolve(request);
      expect(authContext.providerType).toBe('stub');
    });
  });
});
