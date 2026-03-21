import { serve } from '@hono/node-server';
import { app, mountPortalRoutes } from './app.js';
import { createDbConnection } from './db/connection.js';
import {
  registerAuthProvider,
  getConfiguredAuthProvider,
  createStubAuthProvider,
} from './auth/index.js';

const port = parseInt(process.env.PORT || '3001', 10);

// Set up database connection
const { db } = createDbConnection();

// Register auth providers (stub is the default for development)
registerAuthProvider(createStubAuthProvider({ db }));

// Get the configured provider and mount portal routes
const authProvider = getConfiguredAuthProvider();
mountPortalRoutes(authProvider, db);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Backend server running on http://localhost:${info.port}`);
});
