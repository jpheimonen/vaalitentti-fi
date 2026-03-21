/**
 * AI module — public API.
 *
 * Re-exports the AI service, provider configuration, and prompt building
 * utilities for use by the tentti service layer.
 */

// AI service
export {
  type AIService,
  type AIStreamResult,
  createAIService,
  createMockAIService,
  chatMessagesToModelMessages,
  buildTenttiSystemPrompt,
  AIError,
  AIProviderUnavailableError,
  AIRateLimitError,
  AIContentFilterError,
  AIMalformedResponseError,
} from './ai-service.js';

// Provider configuration
export {
  type AIProviderType,
  type AIProviderConfig,
  AIProviderConfigError,
  getAIProviderConfig,
  createLanguageModel,
  initializeLanguageModel,
} from './provider.js';

// Prompt building
export {
  type PromptContext,
  buildSystemPrompt,
} from './prompt-builder.js';
