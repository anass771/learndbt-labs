import { buildApp } from './app.js';
import { config } from './config.js';
import { Db } from './db.js';
import { ensureSeeded } from './seed.js';

const db = new Db(config.dbPath);
ensureSeeded(db);
const app = buildApp(db, { logger: true });
app.listen({ port: config.port, host: config.host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
