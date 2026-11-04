import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import type { Driver } from './drivers/types.js';
import { scanAndRecord } from './history.js';
import { homeDir, labRel, metaDir, resolveInside } from './paths.js';

export interface LabSetup { template?: string; files?: Record<string, string>; init?: string[] }

const TEMPLATE = /^[a-z0-9_-]+$/;

/** When the service runs as root with the docker driver, hand files over to the sandbox user. */
export function ownForSandbox(driver: Driver, target: string) {
  if (driver.name !== 'docker' || process.getuid?.() !== 0) return;
  const walk = (p: string) => {
    try { fs.lchownSync(p, 1000, 1000); } catch { return; }
    if (fs.lstatSync(p).isDirectory()) for (const e of fs.readdirSync(p)) walk(path.join(p, e));
  };
  walk(target);
}

export async function setupLab(driver: Driver, ws: string, lab: string, setup: LabSetup = {}) {
  const rel = labRel(lab);
  const dir = resolveInside(ws, rel);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) return { created: false, path: rel, log: '' };
  fs.mkdirSync(dir, { recursive: true });
  const template = setup.template ?? 'empty';
  if (template !== 'empty') {
    if (!TEMPLATE.test(template)) throw new Error('Invalid template');
    const src = path.join(config.contentDir, 'templates', template);
    if (!fs.existsSync(src)) throw new Error(`Unknown template ${template}`);
    fs.cpSync(src, dir, { recursive: true });
  }
  for (const [file, content] of Object.entries(setup.files ?? {})) {
    const target = resolveInside(ws, `${rel}/${file}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  ownForSandbox(driver, path.join(homeDir(ws), 'labs'));
  let log = '';
  for (const cmd of setup.init ?? []) {
    const r = await driver.exec(ws, cmd, { cwd: rel, timeoutMs: 180_000 });
    log += `$ ${cmd}\n${r.stdout}${r.stderr}`;
    if (r.code !== 0) throw new Error(`Lab setup failed on "${cmd}": ${r.stderr || r.stdout}`);
  }
  scanAndRecord(ws, rel);
  return { created: true, path: rel, log };
}

/** Archives the current lab folder (service-private, nothing is lost) and recreates it. */
export async function resetLab(driver: Driver, ws: string, lab: string, setup: LabSetup = {}) {
  const rel = labRel(lab);
  const dir = resolveInside(ws, rel);
  if (fs.existsSync(dir)) {
    scanAndRecord(ws, rel);
    const archive = path.join(metaDir(ws), 'archive', `${lab}-${Date.now()}`);
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.renameSync(dir, archive);
  }
  return setupLab(driver, ws, lab, setup);
}
