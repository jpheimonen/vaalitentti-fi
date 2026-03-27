/**
 * LLM provider configuration and initialization.
 *
 * Abstracts the LLM provider behind the Vercel AI SDK so that swapping
 * between models (OpenAI, Anthropic, Google) is a configuration change,
 * not a code change.
 *
 * Configuration is read from environment variables:
 * - VAALITENTTI_AI_PROVIDER: 'openai' | 'anthropic' | 'google' (default: 'openai')
 * - VAALITENTTI_AI_MODEL: model ID (default depends on provider)
 * - OPENAI_API_KEY / ANTHROPIC_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY
 *
 * Optional provider-specific configuration:
 * - VAALITENTTI_AI_BASE_URL: custom base URL for OpenAI-compatible providers
 */

import type { LanguageModel } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

/** Supported LLM provider types. */
export type AIProviderType = 'openai' | 'anthropic' | 'google';

/** Default model IDs for each provider. */
const DEFAULT_MODELS: Record<AIProviderType, string> = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-20250514',
  google: 'gemini-2.0-flash',
};

/** AI provider configuration. */
export interface AIProviderConfig {
  /** The provider type. */
  provider: AIProviderType;

  /** The model ID to use. */
  model: string;

  /** Optional custom base URL (for OpenAI-compatible providers). */
  baseUrl?: string;
}

/**
 * Error thrown when the AI provider is not properly configured.
 */
export class AIProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIProviderConfigError';
  }
}

/**
 * Read AI provider configuration from environment variables.
 *
 * @returns The resolved provider configuration.
 * @throws {AIProviderConfigError} If the provider type is unknown.
 */
export function getAIProviderConfig(): AIProviderConfig {
  const provider = (process.env.VAALITENTTI_AI_PROVIDER || 'openai') as AIProviderType;

  if (!['openai', 'anthropic', 'google'].includes(provider)) {
    throw new AIProviderConfigError(
      `Unknown AI provider "${provider}". Supported providers: openai, anthropic, google`,
    );
  }

  const model = process.env.VAALITENTTI_AI_MODEL || DEFAULT_MODELS[provider];
  const baseUrl = process.env.VAALITENTTI_AI_BASE_URL;

  return { provider, model, baseUrl };
}

/**
 * Create a Vercel AI SDK language model from the given configuration.
 *
 * @param config - The AI provider configuration.
 * @returns A Vercel AI SDK LanguageModel instance.
 * @throws {AIProviderConfigError} If the required API key is missing.
 */
export function createLanguageModel(config: AIProviderConfig): LanguageModel {
  switch (config.provider) {
    case 'openai': {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new AIProviderConfigError(
          'OPENAI_API_KEY environment variable is required for the OpenAI provider.',
        );
      }
      const openai = createOpenAI({
        apiKey,
        ...(config.baseUrl && { baseURL: config.baseUrl }),
      });
      return openai(config.model);
    }

    case 'anthropic': {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        throw new AIProviderConfigError(
          'ANTHROPIC_API_KEY environment variable is required for the Anthropic provider.',
        );
      }
      const anthropic = createAnthropic({ apiKey });
      return anthropic(config.model);
    }

    case 'google': {
      const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      if (!apiKey) {
        throw new AIProviderConfigError(
          'GOOGLE_GENERATIVE_AI_API_KEY environment variable is required for the Google provider.',
        );
      }
      const google = createGoogleGenerativeAI({ apiKey });
      return google(config.model);
    }

    default:
      throw new AIProviderConfigError(
        `Unknown AI provider "${config.provider}". Supported providers: openai, anthropic, google`,
      );
  }
}

/**
 * Initialize the language model from environment variables.
 *
 * Convenience function that reads config and creates the model in one step.
 *
 * @returns A configured Vercel AI SDK LanguageModel.
 * @throws {AIProviderConfigError} If configuration is invalid or API key is missing.
 */
export function initializeLanguageModel(): LanguageModel {
  const config = getAIProviderConfig();
  return createLanguageModel(config);
}
