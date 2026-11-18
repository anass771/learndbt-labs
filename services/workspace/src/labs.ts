import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import type { Driver } from './drivers/types.js';
import { scanAndRecord } from './history.js';
import { copyInside, homeDir, labRel, metaDir, mkdirInside, resolveInside, writeInside } from './paths.js';

/**
 * How a lab folder is created. `project` starts the lab from the book's reference project at a given tag
 * (content/reference/<repo>/<tag>.json): its files, the practice data in `practice/`, a profiles.yml and the
 * vendored dbt packages (no network needed).
 */
export interface LabSetup {
  template?: string; files?: Record<string, string>; init?: string[];
  project?: { repo: 'jaffle' | 'shopflow'; tag: string };
}

/** Per reference repository: the dbt profile, and the folder holding its raw data (copied to practice/). */
const PROJECTS = {
  jaffle: {
    data: 'templates/practice',
    profile: `# Platform version of the book's ~/.dbt/profiles.yml (Chapter 6). It lives in the project folder, and the
# practice database is in practice/ inside the lab (the book uses ../practice/practice.duckdb).
jaffle_dbt:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: practice/practice.duckdb
      schema: dbt_learner
      threads: 4
    prod:
      type: duckdb
      path: practice/practice.duckdb
      schema: prod
      threads: 4
`,
  },
  shopflow: {
    data: 'templates/shopflow',
    profile: `# Platform version of the capstone profile (Chapter 26): the ShopFlow database is in practice/.
shopflow:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: practice/shopflow.duckdb
      schema: dbt_learner
      threads: 4
    prod:
      type: duckdb
      path: practice/shopflow.duckdb
      schema: prod
      threads: 4
`,
  },
} as const;

const TAG = /^[a-z0-9_-]+$/;

/** Writes the reference project at `tag` (and its data, profile and packages) into the lab folder. */
function writeProject(ws: string, dir: string, project: NonNullable<LabSetup['project']>) {
  const cfg = PROJECTS[project.repo];
  if (!cfg || !TAG.test(project.tag)) throw new Error('Invalid reference project');
  const snap = JSON.parse(fs.readFileSync(path.join(config.contentDir, 'reference', project.repo, `${project.tag}.json`), 'utf8')) as { files: Record<string, string> };
  const write = (rel: string, content: string) => {
    const target = path.join(dir, rel);
    if (!target.startsWith(dir + path.sep)) throw new Error(`Unsafe path in reference project: ${rel}`);
    mkdirInside(ws, path.dirname(target));
    writeInside(ws, target, content);
  };
  for (const [rel, content] of Object.entries(snap.files)) write(rel, content);
  copyInside(ws, path.join(config.contentDir, cfg.data), path.join(dir, 'practice'));
  if (!snap.files['profiles.yml']) write('profiles.yml', cfg.profile);
  const ignore = snap.files['.gitignore'] ?? '';
  if (!/practice\//.test(ignore)) write('.gitignore', `${ignore.trimEnd()}

# Platform: the practice database is rebuilt by setup.sql
practice/*.duckdb
practice/*.duckdb.wal
`);
  if (snap.files['packages.yml']) {
    const pk = JSON.parse(fs.readFileSync(path.join(config.contentDir, 'reference', 'packages.json'), 'utf8')) as { files: Record<string, string> };
    for (const [rel, content] of Object.entries(pk.files)) write(`dbt_packages/${rel}`, content);
  }
}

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
  mkdirInside(ws, dir);
  const template = setup.template ?? 'empty';
  if (template !== 'empty') {
    if (!TEMPLATE.test(template)) throw new Error('Invalid template');
    const src = path.join(config.contentDir, 'templates', template);
    if (!fs.existsSync(src)) throw new Error(`Unknown template ${template}`);
    copyInside(ws, src, dir);
  }
  if (setup.project) writeProject(ws, dir, setup.project);
  for (const [file, content] of Object.entries(setup.files ?? {})) {
    const target = resolveInside(ws, `${rel}/${file}`);
    mkdirInside(ws, path.dirname(target));
    writeInside(ws, target, content);
  }
  ownForSandbox(driver, path.join(homeDir(ws), 'labs'));
  let log = '';
  const init = [...(setup.project ? ['cd practice && duckdb ' + (setup.project.repo === 'shopflow' ? 'shopflow' : 'practice') + '.duckdb < setup.sql > /dev/null'] : []), ...(setup.init ?? [])];
  for (const cmd of init) {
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
