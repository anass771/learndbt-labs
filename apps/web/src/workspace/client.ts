import { post } from '../lib/api';

import { t } from '../i18n';
export interface TreeNode { name: string; path: string; type: 'file' | 'dir'; size?: number; children?: TreeNode[] }
export interface FileData { path: string; content: string; hash: string }
export interface Version { id: number; hash: string; size: number; source: string; created_at: number; deleted: number }

export class ConflictError extends Error { constructor(readonly current: string, readonly hash: string) { super(t('File changed on disk')); } }

/** Browser client for the Workspace Service, authenticated with a short-lived signed token. */
export class WorkspaceClient {
  private token = '';
  private base = '/ws-api';
  private expires = 0;
  status: any = null;

  async init() {
    const r = await post('/workspace/token');
    this.token = r.token; this.base = r.url; this.status = r.status;
    this.expires = Date.now() + 50 * 60_000;
    return r;
  }

  private async req<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
    if (!this.token || Date.now() > this.expires) await this.init();
    const res = await fetch(`${this.base}${path}`, {
      method, headers: { authorization: `Bearer ${this.token}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && retry) { await this.init(); return this.req(method, path, body, false); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data.current !== undefined) throw new ConflictError(data.current, data.hash);
    if (!res.ok) throw new Error(data.error ?? t('Workspace error {0}', res.status));
    return data as T;
  }

  tree(root = '') { return this.req<{ tree: TreeNode[] }>('GET', `/files?root=${encodeURIComponent(root)}`).then((r) => r.tree); }
  read(path: string) { return this.req<FileData>('GET', `/file?path=${encodeURIComponent(path)}`); }
  write(path: string, content: string, baseHash?: string, force = false) { return this.req<{ hash: string; saved_at: number }>('PUT', '/file', { path, content, base_hash: baseHash, force }); }
  fs(op: 'mkdir' | 'create' | 'delete' | 'rename', path: string, to?: string) { return this.req('POST', '/fs', { op, path, to }); }
  history(path: string) { return this.req<{ versions: Version[] }>('GET', `/history?path=${encodeURIComponent(path)}`).then((r) => r.versions); }
  recent() { return this.req<{ changes: (Version & { path: string })[] }>('GET', '/history').then((r) => r.changes); }
  version(id: number) { return this.req<Version & { path: string; content: string }>('GET', `/history/${id}`); }
  restore(id: number) { return this.req<{ path: string; hash: string }>('POST', `/history/${id}/restore`, {}); }
  info() { return this.req<any>('GET', '/status'); }

  terminalUrl(cwd: string, cols: number, rows: number) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const base = this.base.startsWith('http') ? this.base.replace(/^http/, 'ws') : `${proto}://${location.host}${this.base}`;
    return `${base}/terminal?token=${encodeURIComponent(this.token)}&cwd=${encodeURIComponent(cwd)}&cols=${cols}&rows=${rows}`;
  }
}

export function languageFor(path: string) {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return ({ sql: 'sql', yml: 'yaml', yaml: 'yaml', py: 'python', md: 'markdown', json: 'json', sh: 'shell', csv: 'plaintext', txt: 'plaintext', toml: 'ini', gitignore: 'plaintext' } as Record<string, string>)[ext] ?? 'plaintext';
}
