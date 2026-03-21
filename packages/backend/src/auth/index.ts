/**
 * Authentication module — public API.
 *
 * Re-exports everything needed by the rest of the backend:
 * - Types: AuthProvider interface, AuthError
 * - Middleware: createAuthMiddleware, getAuthContext, AuthVariables
 * - Config: registry and provider selection
 * - Providers: stub provider factory
 */

// Types
export { AuthError, type AuthProvider } from './types.js';

// Middleware
export { createAuthMiddleware, getAuthContext, type AuthVariables } from './middleware.js';

// Configuration / Registry
export {
  registerAuthProvider,
  clearAuthProviders,
  getRegisteredProviderNames,
  getConfiguredAuthProvider,
} from './config.js';

// Providers
export {
  createStubAuthProvider,
  STUB_AUTH_HEADER,
  STUB_AUTH_QUERY_PARAM,
} from './providers/stub.js';
