/**
 * Phase 0 (POC) acceptance — measures the criteria of the architecture document §8.1
 * against a running Workspace Service, and prints a Markdown report.
 *
 *   npx tsx services/workspace/scripts/poc-acceptance.ts --sessions 10,20 [--idle-check] [--keep]
 *
 * Environment: WORKSPACE_URL (default http://127.0.0.1:4100), IDE_URL (default http://127.0.0.1:4101),
 * WORKSPACE_SECRET (same as the service).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const WS_URL = process.env.WORKSPACE_URL ?? 'http://127.0.0.1:4100';
const IDE_URL = process.env.IDE_URL ?? 'http://127.0.0.1:4101';
const SECRET = process.env.WORKSPACE_SECRET ?? 'dev-only-change-me';
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const sessions = (opt('sessions') ?? '10,20').split(',').map(Number).filter(Boolean);
const idleCheck = args.includes('--idle-check');
const keep = args.includes('--keep');
const prefix = `ws_poc${Date.now().toString(36).slice(-5)}`;

const internal = async (method: string, path: string, body?: unknown) => {
  const r = await fetch(`${WS_URL}${path}`, { method, headers: { 'x-internal-secret': SECRET, 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(data)}`);
  return data as any;
};
const token = (ws: string) => {
  const b = Buffer.from(JSON.stringify({ uid: 0, ws, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return `${b}.${crypto.createHmac('sha256', SECRET).update(b).digest('base64url')}`;
};
const user = (ws: string, method: string, path: string, body?: unknown) =>
  fetch(`${WS_URL}${path}`, { method, headers: { authorization: `Bearer ${token(ws)}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json() as any);
const mb = (b?: number | null) => (b == null ? '—' : `${Math.round(b / 1024 / 1024)} Mo`);
const ok = (b: boolean) => (b ? '✅' : '❌');

const report: string[] = [`# Recette POC — phase 0`, '', `Date : ${new Date().toISOString()} · service : ${WS_URL}`, ''];
const created: string[] = [];

async function main() {
  const health = await fetch(`${WS_URL}/health`).then((r) => r.json() as any);
  report.push(`Driver : **${health.driver}**`, '');

  // 1. Creation through the API in < 30 s (cold) — first workspace measured alone.
  const first = `${prefix}a0`;
  const t0 = Date.now();
  const e = await internal('POST', `/internal/workspaces/${first}/ensure`, { profile: { user_name: 'POC user', course: 'Analytics Engineer', level: 'intermediate' } });
  created.push(first);
  const creationSeconds = (Date.now() - t0) / 1000;
  const ideAlive = e.ide ? (await fetch(`${IDE_URL}/ide/${first}/__open?token=${token(first)}`, { redirect: 'manual' })).status === 302 : false;
  report.push('## 1. Création par API et démarrage < 30 s', '', `- Création + VS Code prêt : **${creationSeconds.toFixed(1)} s** ${ok(creationSeconds < 30)}`, `- Ouverture de VS Code via le proxy : ${ok(ideAlive)}`, '');

  // 2. Stop → restart: files and user settings kept.
  await user(first, 'PUT', '/file', { path: 'labs/poc/persist.sql', content: 'select 42 as answer\n' });
  const settingsPath = '.home/.local/share/code-server/User/settings.json';
  const settings = await user(first, 'GET', `/file?path=${encodeURIComponent(settingsPath)}`);
  let personal = false;
  if (settings.content) {
    const s = JSON.parse(settings.content.replace(/^\s*\/\/.*$/gm, ''));
    s['editor.fontSize'] = 19;
    await user(first, 'PUT', '/file', { path: settingsPath, content: JSON.stringify(s, null, 2), force: true });
    personal = true;
  }
  await internal('POST', `/internal/workspaces/${first}/stop`);
  const stopped = (await internal('GET', `/internal/workspaces/${first}/state`)).state;
  const t1 = Date.now();
  await internal('POST', `/internal/workspaces/${first}/ensure`, {});
  const restartSeconds = (Date.now() - t1) / 1000;
  const file = await user(first, 'GET', '/file?path=labs/poc/persist.sql');
  const after = await user(first, 'GET', `/file?path=${encodeURIComponent(settingsPath)}`);
  const settingsKept = personal && /"editor.fontSize":\s*19/.test(after.content ?? '');
  report.push('## 2. Arrêt puis redémarrage : fichiers et réglages conservés', '',
    `- État après arrêt : \`${stopped}\``, `- Redémarrage : **${restartSeconds.toFixed(1)} s**`,
    `- Fichier conservé : ${ok(file.content === 'select 42 as answer\n')}`, `- Réglage personnel VS Code conservé (non écrasé par les défauts) : ${ok(settingsKept)}`, '');

  // 3. Ramp-up to N simultaneous sessions, with RAM / CPU per workspace.
  report.push('## 3. Montée en charge', '', '| Sessions simultanées | Démarrage moyen | Démarrage max | RAM moyenne / workspace | RAM totale | CPU total |', '|---|---|---|---|---|---|');
  let made = 1;
  for (const n of sessions) {
    const batch: string[] = [];
    while (made < n) batch.push(`${prefix}a${made++}`);
    const times = await Promise.all(batch.map(async (ws) => {
      const t = Date.now();
      await internal('POST', `/internal/workspaces/${ws}/ensure`, { profile: { user_name: ws } });
      created.push(ws);
      return (Date.now() - t) / 1000;
    }));
    await new Promise((r) => setTimeout(r, 5000));
    const list = await internal('GET', '/internal/workspaces');
    const mine = list.workspaces.filter((w: any) => w.ws.startsWith(prefix) && w.state === 'running');
    const mem = mine.map((w: any) => w.memory_bytes ?? 0);
    const cpu = mine.reduce((a: number, w: any) => a + (w.cpu_percent ?? 0), 0);
    const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
    report.push(`| ${mine.length} | ${avg.toFixed(1)} s | ${Math.max(0, ...times).toFixed(1)} s | ${mb(mem.reduce((a: number, b: number) => a + b, 0) / Math.max(1, mem.length))} | ${mb(mem.reduce((a: number, b: number) => a + b, 0))} | ${cpu.toFixed(0)} % |`);
  }
  report.push('', '> Mesures **au repos** (VS Code ouvert, sans `dbt build` en cours). Relever aussi `docker stats` pendant une séance réelle.', '');

  // 4. Automatic stop after inactivity.
  report.push('## 4. Arrêt automatique après inactivité', '');
  if (idleCheck) {
    const idle = (await internal('GET', '/internal/workspaces')).idle_minutes as number;
    const deadline = Date.now() + (idle + 2) * 60_000;
    let state = 'running';
    while (Date.now() < deadline && state === 'running') {
      await new Promise((r) => setTimeout(r, 15_000));
      state = (await internal('GET', `/internal/workspaces/${first}/state`)).state;
    }
    report.push(`- Délai configuré : ${idle} min — état final : \`${state}\` ${ok(state === 'stopped')}`, '');
  } else {
    report.push('- Non mesuré (relancer avec `--idle-check`, de préférence avec `WORKSPACE_IDLE_MINUTES=2`).', '');
  }

  // 5. Reproducible image.
  report.push('## 5. Image reproductible', '', '- Construite depuis `infra/workspace-image/Dockerfile` (code-server épinglé par `CODE_SERVER_VERSION`, dbt borné `<2`).', `- Les conteneurs issus d'une ancienne image sont recréés à leur prochain démarrage (\`outdated\`).`, '');
  // 6. Admin access.
  report.push('## 6. Accès formateur', '', '- Rôle `trainer` (ou `admin`) : *Administration → Users → Open workspace*. L\'accès est inscrit dans l\'activité de l\'apprenant.', '');
}

main()
  .catch((e) => { report.push('', `**Erreur :** ${e.message}`); process.exitCode = 1; })
  .finally(async () => {
    if (!keep) await Promise.all(created.map((ws) => internal('POST', `/internal/workspaces/${ws}/stop`).catch(() => {})));
    const md = report.join('\n');
    console.log(md);
    fs.writeFileSync(`poc-report-${new Date().toISOString().slice(0, 10)}.md`, md + '\n');
  });
