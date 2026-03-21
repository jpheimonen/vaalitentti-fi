/**
 * Tests for the auth provider registry and configuration.
 *
 * Covers:
 * - Registering providers
 * - Selecting the configured provider based on AUTH_PROVIDER env var
 * - Error when configured provider is not registered
 * - Clearing the registry
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  registerAuthProvider,
  clearAuthProviders,
  getRegisteredProviderNames,
  getConfiguredAuthProvider,
} from '../config.js';
import type { AuthProvider } from '../types.js';
import type { AuthContext } from '@vaalitentti/shared';

/** Create a minimal mock provider for testing. */
function makeMockProvider(name: string): AuthProvider {
  return {
    name,
    async resolve(): Promise<AuthContext> {
      return { candidateSlug: 'mock', providerType: name };
    },
  };
}

beforeEach(() => {
  clearAuthProviders();
});

afterEach(() => {
  clearAuthProviders();
});

describe('registerAuthProvider', () => {
  it('registers a provider by its name', () => {
    registerAuthProvider(makeMockProvider('test-provider'));
    expect(getRegisteredProviderNames()).toContain('test-provider');
  });

  it('overwrites a provider with the same name', () => {
    registerAuthProvider(makeMockProvider('dupe'));
    registerAuthProvider(makeMockProvider('dupe'));
    expect(getRegisteredProviderNames()).toEqual(['dupe']);
  });
});

describe('getConfiguredAuthProvider', () => {
  it('selects the provider matching AUTH_PROVIDER env var', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      process.env.AUTH_PROVIDER = 'my-provider';
      registerAuthProvider(makeMockProvider('my-provider'));
      registerAuthProvider(makeMockProvider('other-provider'));

      const provider = getConfiguredAuthProvider();
      expect(provider.name).toBe('my-provider');
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });

  it('defaults to "stub" when AUTH_PROVIDER is not set', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      delete process.env.AUTH_PROVIDER;
      registerAuthProvider(makeMockProvider('stub'));

      const provider = getConfiguredAuthProvider();
      expect(provider.name).toBe('stub');
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });

  it('throws if the configured provider is not registered', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      process.env.AUTH_PROVIDER = 'nonexistent';
      registerAuthProvider(makeMockProvider('stub'));

      expect(() => getConfiguredAuthProvider()).toThrow(
        'Auth provider "nonexistent" is not registered',
      );
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });

  it('throws with a clear message listing available providers', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      process.env.AUTH_PROVIDER = 'nonexistent';
      registerAuthProvider(makeMockProvider('stub'));
      registerAuthProvider(makeMockProvider('oauth'));

      expect(() => getConfiguredAuthProvider()).toThrow('Available providers: stub, oauth');
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });

  it('throws with "(none)" when no providers are registered', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      process.env.AUTH_PROVIDER = 'nonexistent';

      expect(() => getConfiguredAuthProvider()).toThrow('Available providers: (none)');
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });

  it('allows adding a new provider without changing middleware or routes', () => {
    const originalEnv = process.env.AUTH_PROVIDER;
    try {
      process.env.AUTH_PROVIDER = 'custom-sso';

      // A new provider — just implement the interface and register it
      const customProvider = makeMockProvider('custom-sso');
      registerAuthProvider(customProvider);

      const provider = getConfiguredAuthProvider();
      expect(provider.name).toBe('custom-sso');
    } finally {
      if (originalEnv === undefined) {
        delete process.env.AUTH_PROVIDER;
      } else {
        process.env.AUTH_PROVIDER = originalEnv;
      }
    }
  });
});

describe('clearAuthProviders', () => {
  it('removes all registered providers', () => {
    registerAuthProvider(makeMockProvider('a'));
    registerAuthProvider(makeMockProvider('b'));

    clearAuthProviders();
    expect(getRegisteredProviderNames()).toEqual([]);
  });
});
