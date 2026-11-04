#!/usr/bin/env node
/**
 * Starts the three services for local development:
 *   API (4000) · Workspace Service (4100) · Web (5173, proxies /api and /ws-api)
 * Usage: npm run dev
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

const secret = process.env.WORKSPACE_SECRET ?? crypto.randomBytes(24).toString('hex');
const env = { ...process.env, WORKSPACE_SECRET: secret };
const services = [
  ['api', ['run', 'dev', '-w', 'apps/api'], '\x1b[38;5;111m'],
  ['workspace', ['run', 'dev', '-w', 'services/workspace'], '\x1b[38;5;150m'],
  ['web', ['run', 'dev', '-w', 'apps/web'], '\x1b[38;5;209m'],
];
const children = services.map(([name, args, color]) => {
  const child = spawn('npm', args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = (d) => d.toString().split('\n').filter(Boolean).forEach((l) => console.log(`${color}[${name}]\x1b[0m ${l}`));
  child.stdout.on('data', out);
  child.stderr.on('data', out);
  child.on('exit', (code) => console.log(`${color}[${name}]\x1b[0m exited with ${code}`));
  return child;
});
const stop = () => { children.forEach((c) => c.kill('SIGTERM')); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log('\n  LearnDBT Labs → http://127.0.0.1:5173  (demo: demo@learndbt.dev / demo1234 · admin@learndbt.dev / admin1234)\n');
