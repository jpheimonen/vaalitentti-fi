/**
 * Authentication provider registry and configuration.
 *
 * Manages the set of available auth providers and selects the active one
 * based on the AUTH_PROVIDER environment variable.
 *
 * To add a new provider:
 * 1. Implement the AuthProvider interface
 * 2. Call registerAuthProvider() with the provider instance
 * 3. Set AUTH_PROVIDER=<provider-name> in your environment
 *
 * No changes to middleware, route handlers, or business logic are needed.
 */

import type { AuthProvider } from './types.js';

/** Internal registry of auth providers, keyed by name. */
const providerRegistry = new Map<string, AuthProvider>();

/**
 * Register an auth provider.
 *
 * The provider's `name` property is used as the registry key.
 * Registering a provider with a name that already exists overwrites the previous entry.
 */
export function registerAuthProvider(provider: AuthProvider): void {
  providerRegistry.set(provider.name, provider);
}

/**
 * Clear all registered providers.
 * Primarily useful for tests to reset state between runs.
 */
export function clearAuthProviders(): void {
  providerRegistry.clear();
}

/**
 * Get the names of all registered providers.
 */
export function getRegisteredProviderNames(): string[] {
  return Array.from(providerRegistry.keys());
}

/**
 * Resolve the active auth provider based on configuration.
 *
 * Reads the `AUTH_PROVIDER` environment variable to determine which
 * registered provider to use. Defaults to 'stub' if the variable is not set.
 *
 * @throws {Error} If the configured provider name is not registered.
 */
export function getConfiguredAuthProvider(): AuthProvider {
  const providerName = process.env.AUTH_PROVIDER ?? 'stub';

  const provider = providerRegistry.get(providerName);

  if (!provider) {
    const registered = getRegisteredProviderNames();
    const available = registered.length > 0 ? registered.join(', ') : '(none)';
    throw new Error(
      `FATAL: Auth provider "${providerName}" is not registered. ` +
        `Available providers: ${available}. ` +
        `Check the AUTH_PROVIDER environment variable.`,
    );
  }

  return provider;
}
