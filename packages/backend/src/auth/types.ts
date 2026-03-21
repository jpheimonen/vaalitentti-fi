/**
 * Authentication provider interface.
 *
 * Defines the contract that all auth providers must implement.
 * The interface makes no assumptions about HOW authentication works —
 * each provider implements whatever mechanism it needs (headers, tokens,
 * cookies, external identity providers, etc.).
 *
 * Route handlers, middleware, and business logic depend only on this
 * interface, never on a specific provider implementation.
 */

import type { AuthContext } from '@vaalitentti/shared';

/**
 * Error thrown when authentication fails.
 * Carries a human-readable message describing why auth failed.
 */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * The interface every authentication provider must implement.
 *
 * To add a new provider:
 * 1. Implement the AuthProvider interface (factory function or class)
 * 2. Register the instance with `registerAuthProvider()`
 * 3. Set the AUTH_PROVIDER env var to the provider's name
 *
 * No changes to middleware, route handlers, or business logic are required.
 */
export interface AuthProvider {
  /** Unique name identifying this provider (e.g. 'stub', 'suomi-fi'). */
  readonly name: string;

  /**
   * Resolve a request to an authenticated candidate identity.
   *
   * @param request - The incoming HTTP request.
   * @returns The AuthContext for the authenticated candidate.
   * @throws {AuthError} If the request cannot be authenticated.
   */
  resolve(request: Request): Promise<AuthContext>;
}
