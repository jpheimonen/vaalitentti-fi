/**
 * Authentication context types.
 *
 * Abstract enough to support multiple auth providers (stub, suomi-fi,
 * magic-link, oauth) without modification. Route handlers receive an
 * AuthContext and never need to know which provider resolved it.
 */

/**
 * The type of authentication provider that resolved the identity.
 * Extensible — add new provider strings as needed.
 */
export type AuthProviderType = 'stub' | 'suomi-fi' | 'magic-link' | 'oauth' | (string & {});

/** The authenticated user context attached to portal requests. */
export interface AuthContext {
  /** Slug of the authenticated candidate. */
  candidateSlug: string;

  /** Which auth provider resolved this identity. */
  providerType: AuthProviderType;

  /**
   * Opaque session or token metadata from the auth provider.
   * The shape depends on the provider — consumers should not
   * inspect this directly.
   */
  sessionMeta?: Record<string, unknown>;
}
