import fs from 'node:fs';
import path from 'node:path';
import type { Driver } from './drivers/types.js';
import { ownForSandbox, writeProject } from './labs.js';
import { homeDir, resolveInside } from './paths.js';

/**
 * Selection playground: the book's reference project at a chapter tag, in `playground/<tag>` of the learner's
 * workspace, where the platform runs real `dbt ls` commands. Nothing is built: `dbt ls` only parses the project.
 */
export interface PlaygroundSetup { tag: string; state?: { from: string; dir: string } }

const TAG = /^ch\d{2}$/;
const STATE_DIR = /^[a-z][a-z0-9_-]{0,40}$/;
const rel = (tag: string) => `playground/${tag}`;

/** A selection is a list of words; only selection flags are allowed, and every word is single-quoted for the shell. */
const FLAGS = new Set(['-s', '--select', '--exclude', '--resource-type', '--resource-types', '--exclude-resource-type',
  '--exclude-resource-types', '--indirect-selection', '--state', '--selector']);
const WORD = /^[A-Za-z0-9_.:+@*,/=\-[\]]+$/;

export class SelectionError extends Error {}

export function selectionArgs(selection: string, stateDir?: string): string[] {
  const text = selection.trim().replace(/^\$\s*/, '').replace(/^dbt\s+(-q\s+)?(ls|list)\b/, '').trim();
  if (text.length > 400) throw new SelectionError('This selection is too long.');
  const words = text.split(/\s+/).filter(Boolean);
  const args: string[] = [];
  let first = true;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!WORD.test(w)) throw new SelectionError(`“${w}” contains a character the playground does not accept.`);
    if (w.startsWith('-')) {
      const flag = w.split('=')[0];
      if (!FLAGS.has(flag)) throw new SelectionError(`The playground only runs selection flags: ${flag} is not one of them.`);
      if (flag === '--state') {
        const v = w.includes('=') ? w.split('=')[1] : words[i + 1];
        if (!stateDir || v?.replace(/^\.\//, '').replace(/\/$/, '') !== stateDir) {
          throw new SelectionError(stateDir ? `The state folder of this project is ${stateDir}.` : 'This project has no state folder.');
        }
      }
      first = false;
      args.push(w);
      continue;
    }
    if (first) { args.push('--select'); first = false; }
    args.push(w);
  }
  return args;
}

const quote = (a: string) => `'${a}'`;

/** A short, readable error: when dbt itself cannot start (a Python traceback), say so and keep only the last line. */
function dbtFailure(what: string, out: string): Error {
  if (/Traceback \(most recent call last\)/.test(out)) {
    const last = out.trim().split('\n').filter((l) => l.trim()).pop()?.trim() ?? '';
    const py = out.match(/python(3\.\d+)/)?.[1];
    return new Error(`dbt cannot start in your workspace${py ? ` (Python ${py})` : ''}: ${last}. dbt 1.11 needs Python 3.10 to 3.13: recreate the virtual environment with Python 3.13 (see the README).`);
  }
  return new Error(`${what}: ${out.trim().split('\n').slice(-6).join('\n')}`);
}

/** Creates the playground project (once) and returns its graph: every node and what it depends on. */
export async function ensurePlayground(driver: Driver, ws: string, setup: PlaygroundSetup) {
  if (!TAG.test(setup.tag)) throw new SelectionError('Invalid project');
  if (setup.state && (!TAG.test(setup.state.from) || !STATE_DIR.test(setup.state.dir))) throw new SelectionError('Invalid state');
  const dir = resolveInside(ws, rel(setup.tag));
  const graphFile = path.join(dir, 'target', 'playground-graph.json');
  if (fs.existsSync(graphFile)) return JSON.parse(fs.readFileSync(graphFile, 'utf8'));

  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  writeProject(dir, { repo: 'jaffle', tag: setup.tag });
  if (setup.state) {
    // The --state folder: the manifest of the project at an earlier tag (as if it had been saved from production).
    const prev = resolveInside(ws, `playground/.state-${setup.state.from}`);
    fs.rmSync(prev, { recursive: true, force: true });
    fs.mkdirSync(prev, { recursive: true });
    writeProject(prev, { repo: 'jaffle', tag: setup.state.from });
    ownForSandbox(driver, path.join(homeDir(ws), 'playground'));
    const r = await driver.exec(ws, 'dbt parse -q', { cwd: `playground/.state-${setup.state.from}`, timeoutMs: 180_000 });
    if (r.code !== 0) throw dbtFailure('Could not prepare the state folder', r.stderr || r.stdout);
    fs.mkdirSync(path.join(dir, setup.state.dir), { recursive: true });
    fs.copyFileSync(path.join(prev, 'target', 'manifest.json'), path.join(dir, setup.state.dir, 'manifest.json'));
    fs.rmSync(prev, { recursive: true, force: true });
  }
  ownForSandbox(driver, path.join(homeDir(ws), 'playground'));
  const r = await driver.exec(ws, "dbt ls -q --output json --output-keys unique_id name resource_type depends_on package_name original_file_path", { cwd: rel(setup.tag), timeoutMs: 180_000 });
  if (r.code !== 0) throw dbtFailure('Could not read the project', r.stderr || r.stdout);
  const nodes = r.stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => {
    const n = JSON.parse(l);
    return { id: n.unique_id, name: n.name, type: n.resource_type, path: n.original_file_path ?? '', parents: [...new Set<string>(n.depends_on?.nodes ?? [])] };
  });
  // dbt ls does not list sources' parents nor exposures' own unique ids the same way; keep only known parents
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) n.parents = n.parents.filter((p) => ids.has(p));
  const graph = { tag: setup.tag, state_dir: setup.state?.dir ?? null, nodes };
  fs.mkdirSync(path.dirname(graphFile), { recursive: true });
  fs.writeFileSync(graphFile, JSON.stringify(graph));
  return graph;
}

/** Runs `dbt ls <selection>` and returns the selected unique ids, with dbt's warnings and errors. */
export async function listSelection(driver: Driver, ws: string, setup: PlaygroundSetup, selection: string) {
  await ensurePlayground(driver, ws, setup);
  const args = selectionArgs(selection, setup.state?.dir);
  const command = ['dbt', 'ls', ...args].join(' ');
  const r = await driver.exec(ws, `dbt ls ${args.map(quote).join(' ')} --output json --output-keys unique_id --log-format json`, { cwd: rel(setup.tag), timeoutMs: 120_000 });
  const ids: string[] = [];
  const messages: { level: 'warn' | 'error'; text: string }[] = [];
  for (const line of `${r.stdout}\n${r.stderr}`.split('\n')) {
    if (!line.startsWith('{')) continue;
    let e: any;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e.info) { if (e.unique_id) ids.push(e.unique_id); continue; }
    if (e.info.name === 'PrintEvent') {
      try { const o = JSON.parse(e.info.msg); if (o.unique_id) ids.push(o.unique_id); } catch { /* not a node line */ }
    } else if (e.info.level === 'warn' || e.info.level === 'error') {
      messages.push({ level: e.info.level, text: String(e.info.msg).replace(/^Encountered an error:\n/, '').trim() });
    }
  }
  return { command, ids, messages, error: messages.some((m) => m.level === 'error') || (r.code !== 0 && !ids.length) ? (messages.find((m) => m.level === 'error')?.text ?? (r.stderr || 'dbt stopped with an error.')) : null };
}
