/**
 * Tests for AI provider configuration.
 *
 * Verifies that provider configuration reads correctly from environment
 * variables, validates inputs, and reports clear errors.
 *
 * Pure unit tests — no real API calls.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getAIProviderConfig,
  createLanguageModel,
  AIProviderConfigError,
} from '../provider.js';

// Store original env values
const originalEnv = { ...process.env };

afterEach(() => {
  // Restore original environment
  process.env = { ...originalEnv };
});

describe('getAIProviderConfig', () => {
  beforeEach(() => {
    delete process.env.VAALITENTTI_AI_PROVIDER;
    delete process.env.VAALITENTTI_AI_MODEL;
    delete process.env.VAALITENTTI_AI_BASE_URL;
  });

  it('defaults to openai provider when no env var is set', () => {
    const config = getAIProviderConfig();
    expect(config.provider).toBe('openai');
  });

  it('defaults to gpt-4o model for openai provider', () => {
    const config = getAIProviderConfig();
    expect(config.model).toBe('gpt-4o');
  });

  it('reads provider from VAALITENTTI_AI_PROVIDER env var', () => {
    process.env.VAALITENTTI_AI_PROVIDER = 'anthropic';
    const config = getAIProviderConfig();
    expect(config.provider).toBe('anthropic');
  });

  it('reads model from VAALITENTTI_AI_MODEL env var', () => {
    process.env.VAALITENTTI_AI_MODEL = 'gpt-3.5-turbo';
    const config = getAIProviderConfig();
    expect(config.model).toBe('gpt-3.5-turbo');
  });

  it('uses default model for anthropic when no model is specified', () => {
    process.env.VAALITENTTI_AI_PROVIDER = 'anthropic';
    const config = getAIProviderConfig();
    expect(config.model).toContain('claude');
  });

  it('uses default model for google when no model is specified', () => {
    process.env.VAALITENTTI_AI_PROVIDER = 'google';
    const config = getAIProviderConfig();
    expect(config.model).toContain('gemini');
  });

  it('reads base URL from VAALITENTTI_AI_BASE_URL env var', () => {
    process.env.VAALITENTTI_AI_BASE_URL = 'https://custom-api.example.com/v1';
    const config = getAIProviderConfig();
    expect(config.baseUrl).toBe('https://custom-api.example.com/v1');
  });

  it('throws AIProviderConfigError for unknown provider', () => {
    process.env.VAALITENTTI_AI_PROVIDER = 'invalid-provider';
    expect(() => getAIProviderConfig()).toThrow(AIProviderConfigError);
    expect(() => getAIProviderConfig()).toThrow('Unknown AI provider');
  });

  it('allows all three supported providers', () => {
    for (const provider of ['openai', 'anthropic', 'google'] as const) {
      process.env.VAALITENTTI_AI_PROVIDER = provider;
      const config = getAIProviderConfig();
      expect(config.provider).toBe(provider);
    }
  });
});

describe('createLanguageModel', () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  });

  it('throws AIProviderConfigError when OpenAI API key is missing', () => {
    expect(() =>
      createLanguageModel({ provider: 'openai', model: 'gpt-4o' }),
    ).toThrow(AIProviderConfigError);
    expect(() =>
      createLanguageModel({ provider: 'openai', model: 'gpt-4o' }),
    ).toThrow('OPENAI_API_KEY');
  });

  it('throws AIProviderConfigError when Anthropic API key is missing', () => {
    expect(() =>
      createLanguageModel({ provider: 'anthropic', model: 'claude-sonnet-4-20250514' }),
    ).toThrow(AIProviderConfigError);
    expect(() =>
      createLanguageModel({ provider: 'anthropic', model: 'claude-sonnet-4-20250514' }),
    ).toThrow('ANTHROPIC_API_KEY');
  });

  it('throws AIProviderConfigError when Google API key is missing', () => {
    expect(() =>
      createLanguageModel({ provider: 'google', model: 'gemini-2.0-flash' }),
    ).toThrow(AIProviderConfigError);
    expect(() =>
      createLanguageModel({ provider: 'google', model: 'gemini-2.0-flash' }),
    ).toThrow('GOOGLE_GENERATIVE_AI_API_KEY');
  });

  it('creates a model when OpenAI API key is present', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    const model = createLanguageModel({ provider: 'openai', model: 'gpt-4o' });
    expect(model).toBeDefined();
  });

  it('creates a model when Anthropic API key is present', () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const model = createLanguageModel({ provider: 'anthropic', model: 'claude-sonnet-4-20250514' });
    expect(model).toBeDefined();
  });

  it('creates a model when Google API key is present', () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-key';
    const model = createLanguageModel({ provider: 'google', model: 'gemini-2.0-flash' });
    expect(model).toBeDefined();
  });

  it('throws for unknown provider type', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(() => createLanguageModel({ provider: 'unknown' as any, model: 'test' })).toThrow(
      AIProviderConfigError,
    );
  });
});
