import { serve } from '@hono/node-server';
import { app, mountPortalRoutes, mountExportRoutes, mountPortalStaticAssets } from './app.js';
import { createDbConnection } from './db/connection.js';
import {
  registerAuthProvider,
  getConfiguredAuthProvider,
  createStubAuthProvider,
} from './auth/index.js';
import {
  getAIProviderConfig,
  createLanguageModel,
  createAIService,
  AIProviderConfigError,
} from './ai/index.js';
import { resolvePersonalityConfig } from '@vaalitentti/shared';
import type { TenttiRoutesOptions } from './tentti/routes.js';
import { getTimeoutConfig, createTimeoutWorker } from './tentti/index.js';
import { getRebuildConfig, getBuildSecretConfig, createPostFinalizationHook } from './rebuild/index.js';

const port = parseInt(process.env.PORT || '3001', 10);

// Set up database connection
const { db } = createDbConnection();

// Register auth providers (stub is the default for development)
registerAuthProvider(createStubAuthProvider({ db }));

// Initialize AI service (optional — falls back to placeholders if not configured)
async function initializeAndStart(): Promise<void> {
  let tenttiOptions: TenttiRoutesOptions = {};

  try {
    const aiConfig = getAIProviderConfig();
    const model = createLanguageModel(aiConfig);
    const aiService = createAIService(model);
    const personality = await resolvePersonalityConfig();

    tenttiOptions = { aiService, personality };
    console.log(`AI service initialized: ${aiConfig.provider}/${aiConfig.model}`);
  } catch (error) {
    if (error instanceof AIProviderConfigError) {
      console.warn(
        `AI service not configured: ${error.message}. Using placeholder responses.`,
      );
    } else {
      console.warn(
        `Failed to initialize AI service: ${error instanceof Error ? error.message : String(error)}. Using placeholder responses.`,
      );
    }
  }

  // Initialize rebuild configuration and post-finalization hook
  const rebuildConfig = getRebuildConfig();
  const postFinalizationHook = createPostFinalizationHook(rebuildConfig);
  tenttiOptions.postFinalizationHook = postFinalizationHook;

  if (rebuildConfig.enabled) {
    console.log(
      `Rebuild trigger enabled: ${rebuildConfig.repoOwner}/${rebuildConfig.repoName} ` +
        `(event: ${rebuildConfig.eventType}).`,
    );
  } else {
    console.log('Rebuild trigger disabled. Set REBUILD_ENABLED=true to enable.');
  }

  // Initialize build secret and mount export routes
  const buildSecretConfig = getBuildSecretConfig();
  mountExportRoutes(db, buildSecretConfig.buildSecret);

  // Get the configured provider and mount portal routes
  const authProvider = getConfiguredAuthProvider();
  mountPortalRoutes(authProvider, db, tenttiOptions);

  // Serve portal static assets (must be after API routes to avoid conflicts)
  mountPortalStaticAssets();

  // Start the timeout enforcement worker (with post-finalization hook)
  const timeoutConfig = getTimeoutConfig();
  const timeoutWorker = createTimeoutWorker({
    db,
    config: timeoutConfig,
    postFinalizationHook,
  });
  timeoutWorker.start();

  const server = serve({ fetch: app.fetch, port }, (info) => {
    console.log(`Backend server running on http://localhost:${info.port}`);
  });

  // Graceful shutdown: stop the timeout worker when the server shuts down
  const shutdown = () => {
    timeoutWorker.stop();
    server.close();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

initializeAndStart().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
