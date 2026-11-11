/**
 * Discussions: a public question & answer space under every lesson and every lab step.
 * Visible to all approved users; posts are published immediately and moderated afterwards
 * by trainers and admins (hide / restore / pin an answer / delete), with learner reports.
 */
import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireStaff, requireUser } from '../auth.js';
import { audit } from '../services/audit.js';

export const MAX_BODY = 8000;
const MAX_POSTS_PER_HOUR = 30;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES_PER_HOUR = 40;

/** Recognises the image format from its first bytes (the declared type is never trusted; no SVG). */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 6 && (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a')) return 'image/gif';
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

interface Post {
  id: number; target: string; parent_id: number | null; user_id: number | null; body: string; pinned: number; resolved: number;
  hidden_at: string | null; hidden_reason: string | null; deleted_at: string | null; created_at: string; edited_at: string | null;
  author_name: string | null; author_role: string | null;
}

const isStaff = (req: FastifyRequest) => req.user!.role === 'admin' || req.user!.role === 'trainer';

export function discussionRoutes(app: FastifyInstance, db: Db) {
  /** Resolves a target to a human label and a link, or undefined if it does not exist. */
  function describeTarget(target: string): { label: string; url: string } | undefined {
    const lesson = /^lesson:([\w.-]+)$/.exec(target);
    if (lesson) {
      const l = db.get('SELECT l.title, m.title module FROM lessons l JOIN modules m ON m.id = l.module_id WHERE l.id = ?', lesson[1]);
      return l ? { label: `${l.module} › ${l.title}`, url: `/app/lessons/${lesson[1]}` } : undefined;
    }
    const lab = /^lab:([\w.-]+):([\w.-]+)$/.exec(target);
    if (lab) {
      const l = db.get('SELECT title, data FROM labs WHERE id = ?', lab[1]);
      if (!l) return undefined;
      const steps = json.parse<{ steps: { id: string; title: string }[] }>(l.data, { steps: [] }).steps;
      const i = steps.findIndex((s) => s.id === lab[2]);
      return i < 0 ? undefined : { label: `${l.title} › Step ${i + 1} — ${steps[i].title}`, url: `/app/labs/${lab[1]}?step=${encodeURIComponent(lab[2])}` };
    }
    return undefined;
  }

  const getPost = (id: number) => db.get<Post>(
    `SELECT p.*, u.name author_name, u.role author_role FROM discussion_posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?`, id);

  const cleanBody = (v: unknown) => String(v ?? '').replace(/\r\n/g, '\n').replace(/\s+$/, '').replace(/^\n+/, '');

  /** What a given viewer may see of a post. Hidden content stays visible to staff and to its author. */
  function view(p: Post, req: FastifyRequest) {
    const uid = req.user!.id;
    const mine = p.user_id === uid;
    const staff = isStaff(req);
    const hidden = !!p.hidden_at;
    const deleted = !!p.deleted_at;
    const showBody = !deleted && (!hidden || staff || mine);
    return {
      id: p.id, parent_id: p.parent_id,
      author: p.user_id ? { id: p.user_id, name: p.author_name, role: p.author_role } : null,
      body: showBody ? p.body : '',
      created_at: p.created_at, edited_at: p.edited_at,
      pinned: !!p.pinned, resolved: !!p.resolved, hidden, deleted,
      hidden_reason: hidden && (staff || mine) ? p.hidden_reason : null,
      mine,
      reported_by_me: !!db.get('SELECT 1 x FROM discussion_reports WHERE post_id = ? AND user_id = ?', p.id, uid),
      reports: staff ? Number(db.get('SELECT count(*) n FROM discussion_reports WHERE post_id = ? AND resolved_at IS NULL', p.id)?.n ?? 0) : undefined,
    };
  }

  /** Image upload: JSON { data: base64 } (the API only accepts JSON, see the CSRF guard). Returns its URL. */
  app.post('/api/discussions/images', { preHandler: requireUser, bodyLimit: Math.ceil(MAX_IMAGE_BYTES * 1.4) + 1024 }, async (req, reply) => {
    const raw = String((req.body as any)?.data ?? '').replace(/^data:[^,]*,/, '');
    const buf = Buffer.from(raw, 'base64');
    if (!buf.length) return reply.code(400).send({ error: 'The image is empty' });
    if (buf.length > MAX_IMAGE_BYTES) return reply.code(413).send({ error: 'The image is too large (5 MB max)' });
    const mime = sniffImage(buf);
    if (!mime) return reply.code(415).send({ error: 'Only PNG, JPEG, GIF and WebP images are accepted' });
    const recent = Number(db.get("SELECT count(*) n FROM discussion_images WHERE user_id = ? AND created_at >= datetime('now','-1 hour')", req.user!.id)?.n ?? 0);
    if (recent >= MAX_IMAGES_PER_HOUR) return reply.code(429).send({ error: 'Too many images. Please wait a little.' });
    const id = crypto.randomBytes(16).toString('hex');
    db.run('INSERT INTO discussion_images (id, user_id, mime, bytes, data) VALUES (?,?,?,?,?)', id, req.user!.id, mime, buf.length, buf);
    return { id, url: `/api/discussions/images/${id}`, mime, bytes: buf.length };
  });

  app.get('/api/discussions/images/:id', { preHandler: requireUser }, async (req, reply) => {
    const id = String((req.params as any).id);
    if (!/^[a-f0-9]{32}$/.test(id)) return reply.code(404).send({ error: 'Image not found' });
    const img = db.get<{ mime: string; data: Uint8Array }>('SELECT mime, data FROM discussion_images WHERE id = ?', id);
    if (!img) return reply.code(404).send({ error: 'Image not found' });
    return reply.header('content-type', img.mime).header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox")
      .header('cache-control', 'private, max-age=31536000, immutable').send(Buffer.from(img.data));
  });

  app.get('/api/discussions', { preHandler: requireUser }, async (req, reply) => {
    const target = String((req.query as any)?.target ?? '');
    if (!describeTarget(target)) return reply.code(404).send({ error: 'Unknown discussion' });
    const staff = isStaff(req);
    const rows = db.all<Post>(
      `SELECT p.*, u.name author_name, u.role author_role FROM discussion_posts p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.target = ? ORDER BY p.id`, target);
    const replies = new Map<number, Post[]>();
    for (const r of rows) if (r.parent_id) replies.set(r.parent_id, [...(replies.get(r.parent_id) ?? []), r]);
    // Hidden posts are shown to staff and their author; others only see them as a placeholder when replies depend on them.
    const visibleTo = (p: Post) => !p.deleted_at && (!p.hidden_at || staff || p.user_id === req.user!.id);
    const threads = rows.filter((r) => !r.parent_id).map((t) => {
      const rs = (replies.get(t.id) ?? []).filter(visibleTo).sort((a, b) => b.pinned - a.pinned || a.id - b.id);
      return { t, rs };
    }).filter(({ t, rs }) => visibleTo(t) || rs.length > 0)
      .sort((a, b) => b.t.id - a.t.id)
      .map(({ t, rs }) => ({ ...view(t, req), replies: rs.map((r) => view(r, req)) }));
    return { target, threads, can_moderate: staff, max_length: MAX_BODY };
  });

  /** Number of visible questions per target, e.g. ?prefix=lab:<id>: for the step badges of a lab. */
  app.get('/api/discussions/counts', { preHandler: requireUser }, async (req, reply) => {
    const prefix = String((req.query as any)?.prefix ?? '');
    if (!/^(lesson|lab):[\w.:-]+$/.test(prefix)) return reply.code(400).send({ error: 'Invalid prefix' });
    const rows = db.all(
      `SELECT target, count(*) n FROM discussion_posts WHERE substr(target, 1, ?) = ? AND parent_id IS NULL AND deleted_at IS NULL AND hidden_at IS NULL GROUP BY target`,
      prefix.length, prefix);
    return { counts: Object.fromEntries(rows.map((r) => [r.target, Number(r.n)])) };
  });

  app.post('/api/discussions', { preHandler: requireUser }, async (req, reply) => {
    const b = (req.body ?? {}) as { target?: string; body?: string; parent_id?: number };
    const target = String(b.target ?? '');
    if (!describeTarget(target)) return reply.code(404).send({ error: 'Unknown discussion' });
    const body = cleanBody(b.body);
    if (!body.trim()) return reply.code(400).send({ error: 'The message is empty' });
    if (body.length > MAX_BODY) return reply.code(400).send({ error: `The message is too long (${MAX_BODY} characters max)` });
    const recent = Number(db.get("SELECT count(*) n FROM discussion_posts WHERE user_id = ? AND created_at >= datetime('now','-1 hour')", req.user!.id)?.n ?? 0);
    if (recent >= MAX_POSTS_PER_HOUR) return reply.code(429).send({ error: 'You are posting too fast. Please wait a little.' });
    let parentId: number | null = null;
    if (b.parent_id !== undefined && b.parent_id !== null) {
      const parent = getPost(Number(b.parent_id));
      if (!parent || parent.target !== target || parent.deleted_at) return reply.code(404).send({ error: 'Question not found' });
      parentId = parent.parent_id ?? parent.id; // one level of replies
    }
    const r = db.run('INSERT INTO discussion_posts (target, parent_id, user_id, body) VALUES (?,?,?,?)', target, parentId, req.user!.id, body);
    return view(getPost(Number(r.lastInsertRowid))!, req);
  });

  const own = (req: FastifyRequest, reply: FastifyReply) => {
    const p = getPost(Number((req.params as any).id));
    if (!p || p.deleted_at) { reply.code(404).send({ error: 'Message not found' }); return undefined; }
    return p;
  };

  app.patch('/api/discussions/:id', { preHandler: requireUser }, async (req, reply) => {
    const p = own(req, reply); if (!p) return;
    if (p.user_id !== req.user!.id) return reply.code(403).send({ error: 'You can only edit your own messages' });
    const body = cleanBody((req.body as any)?.body);
    if (!body.trim()) return reply.code(400).send({ error: 'The message is empty' });
    if (body.length > MAX_BODY) return reply.code(400).send({ error: `The message is too long (${MAX_BODY} characters max)` });
    db.run("UPDATE discussion_posts SET body = ?, edited_at = datetime('now') WHERE id = ?", body, p.id);
    return view(getPost(p.id)!, req);
  });

  app.delete('/api/discussions/:id', { preHandler: requireUser }, async (req, reply) => {
    const p = own(req, reply); if (!p) return;
    const mine = p.user_id === req.user!.id;
    if (!mine && req.user!.role !== 'admin') return reply.code(403).send({ error: 'You can only delete your own messages' });
    removePost(db, p.id);
    if (!mine) audit(db, { id: req.user!.id, email: req.user!.email }, 'discussion.delete', p.user_id ? { id: p.user_id } : null, { post_id: p.id, target: p.target });
    return { ok: true };
  });

  /** Thread author or staff marks the question as answered. */
  app.post('/api/discussions/:id/resolve', { preHandler: requireUser }, async (req, reply) => {
    const p = own(req, reply); if (!p) return;
    if (p.parent_id) return reply.code(400).send({ error: 'Only a question can be marked as resolved' });
    if (p.user_id !== req.user!.id && !isStaff(req)) return reply.code(403).send({ error: 'Only the author or a trainer can do this' });
    db.run('UPDATE discussion_posts SET resolved = ? WHERE id = ?', (req.body as any)?.resolved === false ? 0 : 1, p.id);
    return view(getPost(p.id)!, req);
  });

  app.post('/api/discussions/:id/report', { preHandler: requireUser }, async (req, reply) => {
    const p = own(req, reply); if (!p) return;
    if (p.user_id === req.user!.id) return reply.code(400).send({ error: 'You cannot report your own message' });
    const reason = String((req.body as any)?.reason ?? '').trim().slice(0, 500) || null;
    db.run(`INSERT INTO discussion_reports (post_id, user_id, reason) VALUES (?,?,?)
            ON CONFLICT (post_id, user_id) DO UPDATE SET reason = excluded.reason, created_at = datetime('now'), resolved_at = NULL`, p.id, req.user!.id, reason);
    return { ok: true };
  });

  /** Trainers and admins: hide / restore a message, pin / unpin an answer. */
  app.post('/api/discussions/:id/moderate', { preHandler: requireStaff }, async (req, reply) => {
    const p = own(req, reply); if (!p) return;
    const { action, reason } = (req.body ?? {}) as { action?: string; reason?: string };
    const actor = { id: req.user!.id, email: req.user!.email };
    const target = p.user_id ? { id: p.user_id } : null;
    if (action === 'hide') {
      db.run("UPDATE discussion_posts SET hidden_at = datetime('now'), hidden_by = ?, hidden_reason = ? WHERE id = ?", req.user!.id, String(reason ?? '').trim().slice(0, 300) || null, p.id);
      db.run("UPDATE discussion_reports SET resolved_at = datetime('now') WHERE post_id = ? AND resolved_at IS NULL", p.id);
      audit(db, actor, 'discussion.hide', target, { post_id: p.id, target: p.target, reason: reason ?? null });
    } else if (action === 'unhide') {
      db.run('UPDATE discussion_posts SET hidden_at = NULL, hidden_by = NULL, hidden_reason = NULL WHERE id = ?', p.id);
      audit(db, actor, 'discussion.unhide', target, { post_id: p.id, target: p.target });
    } else if (action === 'pin' || action === 'unpin') {
      if (!p.parent_id) return reply.code(400).send({ error: 'Only an answer can be pinned' });
      db.run('UPDATE discussion_posts SET pinned = ? WHERE id = ?', action === 'pin' ? 1 : 0, p.id);
      if (action === 'pin') db.run('UPDATE discussion_posts SET resolved = 1 WHERE id = ?', p.parent_id);
    } else if (action === 'dismiss_reports') {
      db.run("UPDATE discussion_reports SET resolved_at = datetime('now') WHERE post_id = ? AND resolved_at IS NULL", p.id);
      audit(db, actor, 'discussion.dismiss_reports', target, { post_id: p.id, target: p.target });
    } else return reply.code(400).send({ error: 'Unknown action' });
    return view(getPost(p.id)!, req);
  });

  /** Moderation queue of the portal: reported, hidden or latest messages across the platform. */
  app.get('/api/admin/discussions', { preHandler: requireStaff }, async (req) => {
    const filter = String((req.query as any)?.filter ?? 'reported');
    const where = filter === 'reported'
      ? 'EXISTS (SELECT 1 FROM discussion_reports r WHERE r.post_id = p.id AND r.resolved_at IS NULL)'
      : filter === 'hidden' ? 'p.hidden_at IS NOT NULL' : '1 = 1';
    const rows = db.all<Post & { author_email: string | null }>(
      `SELECT p.*, u.name author_name, u.role author_role, u.email author_email FROM discussion_posts p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.deleted_at IS NULL AND ${where} ORDER BY p.id DESC LIMIT 200`);
    return {
      counts: {
        reported: Number(db.get('SELECT count(DISTINCT r.post_id) n FROM discussion_reports r JOIN discussion_posts p ON p.id = r.post_id WHERE r.resolved_at IS NULL AND p.deleted_at IS NULL')?.n ?? 0),
        hidden: Number(db.get('SELECT count(*) n FROM discussion_posts WHERE hidden_at IS NOT NULL AND deleted_at IS NULL')?.n ?? 0),
        total: Number(db.get('SELECT count(*) n FROM discussion_posts WHERE deleted_at IS NULL')?.n ?? 0),
      },
      posts: rows.map((p) => ({
        ...view(p, req),
        author_email: p.author_email,
        target: p.target,
        where: describeTarget(p.target) ?? { label: p.target, url: '' },
        report_reasons: db.all('SELECT r.reason, r.created_at, u.name FROM discussion_reports r LEFT JOIN users u ON u.id = r.user_id WHERE r.post_id = ? AND r.resolved_at IS NULL ORDER BY r.created_at', p.id),
      })),
    };
  });
}

/** Deletes a post. A question that still has answers keeps its place as "deleted" so the answers stay readable. */
export function removePost(db: Db, id: number) {
  const hasReplies = !!db.get('SELECT 1 x FROM discussion_posts WHERE parent_id = ? AND deleted_at IS NULL', id);
  if (hasReplies) db.run("UPDATE discussion_posts SET body = '', deleted_at = datetime('now'), pinned = 0 WHERE id = ?", id);
  else {
    const parent = db.get('SELECT parent_id FROM discussion_posts WHERE id = ?', id)?.parent_id as number | null;
    db.run('DELETE FROM discussion_posts WHERE id = ?', id);
    // A deleted question whose last answer goes away disappears too.
    if (parent && !db.get('SELECT 1 x FROM discussion_posts WHERE parent_id = ?', parent)) db.run('DELETE FROM discussion_posts WHERE id = ? AND deleted_at IS NOT NULL', parent);
  }
}
