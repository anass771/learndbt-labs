import { buildApp } from './app.js';
import { config } from './config.js';
import { getDriver } from './drivers/index.js';
import { createIdeProxy } from './ide-proxy.js';

const driver = await getDriver();
const app = await buildApp({ logger: true, driver });
await app.listen({ port: config.port, host: config.host });

// VS Code reverse proxy on its own port (HTTP + WebSocket upgrades), see ide-proxy.ts.
const ide = createIdeProxy(driver);
ide.listen(config.idePort, config.ideHost, () => app.log.info(`VS Code proxy listening on http://${config.ideHost}:${config.idePort}/ide/<workspace>/`));
