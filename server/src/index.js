import 'dotenv/config';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import { getManifest, invalidateManifest } from './manifest.js';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8080);
const CONTENT_DIR = resolve(here, '..', process.env.CONTENT_DIR ?? '../content');
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? '';
const ALLOW_REGISTER = (process.env.ALLOW_REGISTER ?? 'true') !== 'false';

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Set JWT_SECRET in .env to a random string of at least 32 characters (see .env.example).');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);

// ------------------------------------------------------------------ helpers
const wrapErr = (status, error) => Object.assign(new Error(error), { status });

/** Tiny in-memory rate limiter for login/register. */
const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, _res, next) => {
    const key = `${req.path}:${req.ip}`;
    const now = Date.now();
    const h = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    h.push(now);
    hits.set(key, h);
    if (h.length > max) return next(wrapErr(429, 'Too many attempts. Try again in a few minutes.'));
    next();
  };
}
setInterval(() => hits.clear(), 60 * 60 * 1000).unref();

function auth(req, _res, next) {
  const m = (req.headers.authorization ?? '').match(/^Bearer (.+)$/);
  if (!m) return next(wrapErr(401, 'Not logged in.'));
  try {
    const p = jwt.verify(m[1], JWT_SECRET);
    req.user = { id: p.sub, username: p.username };
    next();
  } catch {
    next(wrapErr(401, 'Session expired. Log in again.'));
  }
}

function adminOnly(req, _res, next) {
  const m = (req.headers.authorization ?? '').match(/^Bearer (.+)$/);
  if (!ADMIN_TOKEN || ADMIN_TOKEN.length < 16 || !m || m[1] !== ADMIN_TOKEN) return next(wrapErr(403, 'Admin token required.'));
  next();
}

const tokenFor = (u) => jwt.sign({ sub: u.id, username: u.username }, JWT_SECRET, { expiresIn: '90d' });

/** Resolve a user-supplied relative path inside CONTENT_DIR, refusing anything that escapes it. */
function contentPath(parts) {
  const rel = (Array.isArray(parts) ? parts.join('/') : String(parts ?? '')).replace(/\\/g, '/');
  if (!rel || rel.split('/').some((seg) => !seg || seg === '..' || seg.startsWith('.'))) throw wrapErr(400, 'Bad path.');
  const abs = resolve(CONTENT_DIR, rel);
  if (!abs.startsWith(CONTENT_DIR + sep)) throw wrapErr(400, 'Bad path.');
  return abs;
}

// ------------------------------------------------------------------ public
app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/manifest', async (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json(await getManifest(CONTENT_DIR));
});

// Asset files. URLs carry ?v=<hash>, so they can be cached for a long time.
app.use(
  '/files',
  express.static(CONTENT_DIR, { dotfiles: 'ignore', index: false, maxAge: '30d', fallthrough: false }),
);

// ------------------------------------------------------------------ accounts
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;

app.post('/api/auth/register', express.json(), rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  if (!ALLOW_REGISTER) throw wrapErr(403, 'Registration is closed on this server.');
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) throw wrapErr(400, 'Username: 3–32 letters, numbers, _ . -');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw wrapErr(400, 'Password must be at least 8 characters.');
  const hash = await bcrypt.hash(password, 12);
  try {
    const [r] = await pool.execute('INSERT INTO users (username, password_hash, last_login_at) VALUES (?, ?, NOW())', [username, hash]);
    res.status(201).json({ token: tokenFor({ id: r.insertId, username }), username });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw wrapErr(409, 'That username is taken.');
    throw e;
  }
});

app.post('/api/auth/login', express.json(), rateLimit(20, 15 * 60 * 1000), async (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') throw wrapErr(400, 'Enter a username and password.');
  const [rows] = await pool.execute('SELECT id, username, password_hash FROM users WHERE username = ?', [username]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) throw wrapErr(401, 'Wrong username or password.');
  await pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [u.id]);
  res.json({ token: tokenFor(u), username: u.username });
});

app.get('/api/me', auth, (req, res) => res.json({ username: req.user.username }));

app.delete('/api/me', auth, express.json(), async (req, res) => {
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(String(req.body?.password ?? ''), rows[0].password_hash))) throw wrapErr(401, 'Wrong password.');
  await pool.execute('DELETE FROM users WHERE id = ?', [req.user.id]);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ saves
const SLOT_RE = /^[a-z0-9-]{1,32}$/;
const MAX_SLOTS = 40;

app.get('/api/saves', auth, async (req, res) => {
  const [rows] = await pool.execute('SELECT slot, updated_at, data FROM saves WHERE user_id = ?', [req.user.id]);
  res.json({ saves: rows.map((r) => ({ slot: r.slot, updatedAt: Number(r.updated_at), data: JSON.parse(r.data) })) });
});

app.put('/api/saves/:slot', auth, express.json({ limit: '4mb' }), async (req, res) => {
  const { slot } = req.params;
  const { updatedAt, data } = req.body ?? {};
  if (!SLOT_RE.test(slot)) throw wrapErr(400, 'Bad slot name.');
  if (!Number.isFinite(updatedAt) || data === undefined) throw wrapErr(400, 'Need updatedAt and data.');
  const [[{ n }]] = await pool.execute('SELECT COUNT(*) AS n FROM saves WHERE user_id = ? AND slot <> ?', [req.user.id, slot]);
  if (n >= MAX_SLOTS) throw wrapErr(400, 'Too many save slots.');
  // Only overwrite if this copy is newer than what we have ("newest wins").
  await pool.execute(
    `INSERT INTO saves (user_id, slot, updated_at, data) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       data = IF(VALUES(updated_at) >= updated_at, VALUES(data), data),
       updated_at = GREATEST(updated_at, VALUES(updated_at))`,
    [req.user.id, slot, Math.floor(updatedAt), JSON.stringify(data)],
  );
  res.json({ ok: true });
});

app.delete('/api/saves/:slot', auth, async (req, res) => {
  await pool.execute('DELETE FROM saves WHERE user_id = ? AND slot = ?', [req.user.id, req.params.slot]);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ admin: upload content without SSH
// curl -X PUT -H "Authorization: Bearer $ADMIN_TOKEN" --data-binary @mafuyu_smile.png \
//      https://your-vps/admin/files/chars/mafuyu/smile.png
app.put('/admin/files/*path', adminOnly, express.raw({ type: () => true, limit: process.env.UPLOAD_LIMIT ?? '200mb' }), async (req, res) => {
  const abs = contentPath(req.params.path);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, req.body);
  invalidateManifest();
  res.json({ ok: true, bytes: req.body.length });
});

app.delete('/admin/files/*path', adminOnly, async (req, res) => {
  await rm(contentPath(req.params.path), { force: true });
  invalidateManifest();
  res.json({ ok: true });
});

app.post('/admin/rescan', adminOnly, async (_req, res) => {
  invalidateManifest();
  const m = await getManifest(CONTENT_DIR);
  res.json({ version: m.version, files: Object.keys(m.files).length });
});

// ------------------------------------------------------------------ errors
app.use((err, _req, res, _next) => {
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Server error.' : err.message });
});

await mkdir(CONTENT_DIR, { recursive: true });
app.listen(PORT, () => {
  console.log(`Yoru Stories server on :${PORT}`);
  console.log(`Serving content from ${CONTENT_DIR}`);
});
