import { buildApp } from './app.js';
import { config } from './config.js';
import { Db } from './db.js';
import { ensureSeeded } from './seed.js';
import { startOutboxWorker } from './services/mailer.js';

// Refuse to start in production with the development secret: it signs the workspace access tokens.
if (config.cookieSecure && config.workspaceSecret === 'dev-only-change-me') {
  console.error('WORKSPACE_SECRET must be set to a long random value in production.');
  process.exit(1);
}

const db = new Db(config.dbPath);
ensureSeeded(db);
const app = buildApp(db, { logger: true });
startOutboxWorker(db);
app.listen({ port: config.port, host: config.host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
