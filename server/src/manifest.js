// Builds the asset manifest: every file under CONTENT_DIR with its SHA-256 and size.
// The app compares this with its own copy and downloads only new or changed files.
// Hashes are cached by (size, mtime), so a rebuild after adding one file is fast.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const cache = new Map(); // abs path -> { size, mtimeMs, hash }
let current = null;
let building = null;
let lastBuild = 0;
const MIN_REBUILD_MS = 5000;

function hashFile(p) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(p).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

async function walk(dir, out) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue; // hidden + reserved (_stage.html)
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

async function build(root) {
  const files = {};
  for (const abs of await walk(root, [])) {
    const st = await stat(abs);
    let c = cache.get(abs);
    if (!c || c.size !== st.size || c.mtimeMs !== st.mtimeMs) {
      c = { size: st.size, mtimeMs: st.mtimeMs, hash: await hashFile(abs) };
      cache.set(abs, c);
    }
    files[relative(root, abs).split(sep).join('/')] = { hash: c.hash, size: c.size };
  }
  const version = createHash('sha256')
    .update(JSON.stringify(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))))
    .digest('hex')
    .slice(0, 16);
  return { version, generatedAt: new Date().toISOString(), files };
}

/** Returns the manifest, rescanning the folder at most every few seconds. */
export async function getManifest(root) {
  const now = Date.now();
  if (current && now - lastBuild < MIN_REBUILD_MS) return current;
  if (!building) {
    building = build(root)
      .then((m) => {
        current = m;
        lastBuild = Date.now();
        return m;
      })
      .finally(() => (building = null));
  }
  return building;
}

export function invalidateManifest() {
  lastBuild = 0;
}
