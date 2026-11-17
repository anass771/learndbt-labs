/**
 * Where a workspace's VS Code (code-server) answers, and how to reach it.
 *
 * - docker driver: a Unix socket in a folder that only this workspace's container (and this service) can see.
 *   The container has NO network at all, so no learner can reach another learner's VS Code (which runs without a password).
 * - local driver (development): a port on 127.0.0.1.
 */
import http from 'node:http';

export type IdeTarget = { socketPath: string } | { host: string; port: number };

export const isSocket = (t: IdeTarget): t is { socketPath: string } => 'socketPath' in t;

/** The `target` option of http-proxy for this VS Code. */
export const proxyTarget = (t: IdeTarget) => (isSocket(t) ? { socketPath: t.socketPath } : { host: t.host, port: t.port, protocol: 'http:' });

/** True when VS Code answers /healthz within `timeoutMs`. */
export function ideHealthy(t: IdeTarget, timeoutMs = 1000): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request({ ...(isSocket(t) ? { socketPath: t.socketPath } : { host: t.host, port: t.port }), path: '/healthz', method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 500);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
    req.end();
  });
}

/** Waits until VS Code answers, up to `timeoutSeconds`. */
export async function waitForIde(t: IdeTarget, timeoutSeconds: number) {
  const deadline = Date.now() + timeoutSeconds * 1000;
  while (Date.now() < deadline) {
    if (await ideHealthy(t)) return true;
    await new Promise((res) => setTimeout(res, 250));
  }
  return false;
}
