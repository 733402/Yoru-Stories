// Asset sync: compare the server manifest with what's on the device and download only what changed.
// Files are never deleted when they disappear from the server, so everything you already
// downloaded keeps working offline.
import { Directory, File } from 'expo-file-system';
import { assetFile, ensureRoot, loadLocalManifest, Manifest, saveLocalManifest } from './localAssets';

export interface SyncProgress {
  phase: 'checking' | 'downloading' | 'done' | 'offline' | 'error' | 'no-server';
  done: number;
  total: number;
  bytesDone: number;
  bytesTotal: number;
  message?: string;
}

const CONCURRENCY = 4;

function joinUrl(base: string, path: string) {
  return base.replace(/\/+$/, '') + '/' + path.split('/').map(encodeURIComponent).join('/');
}

async function fetchWithTimeout(url: string, ms: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { signal: ctl.signal, headers: { 'Cache-Control': 'no-cache' } });
  } finally {
    clearTimeout(t);
  }
}

let running: Promise<SyncProgress> | null = null;

export function syncAssets(serverUrl: string, onProgress: (p: SyncProgress) => void): Promise<SyncProgress> {
  if (!running) running = doSync(serverUrl, onProgress).finally(() => (running = null));
  return running;
}

async function doSync(serverUrl: string, onProgress: (p: SyncProgress) => void): Promise<SyncProgress> {
  const report = (p: SyncProgress) => {
    onProgress(p);
    return p;
  };
  if (!serverUrl.trim()) return report({ phase: 'no-server', done: 0, total: 0, bytesDone: 0, bytesTotal: 0 });

  report({ phase: 'checking', done: 0, total: 0, bytesDone: 0, bytesTotal: 0 });
  let remote: Manifest;
  try {
    const res = await fetchWithTimeout(joinUrl(serverUrl, 'api/manifest'), 10000);
    if (!res.ok) throw new Error(`server answered ${res.status}`);
    remote = await res.json();
  } catch (e: any) {
    // No connection: keep using what is already on the device.
    return report({ phase: 'offline', done: 0, total: 0, bytesDone: 0, bytesTotal: 0, message: String(e?.message ?? e) });
  }

  ensureRoot();
  const local = loadLocalManifest();
  const next: Manifest = { version: local.version, files: { ...local.files } };
  const todo = Object.entries(remote.files).filter(([p, f]) => next.files[p]?.hash !== f.hash || !assetFile(p).exists);
  const bytesTotal = todo.reduce((a, [, f]) => a + f.size, 0);
  let done = 0;
  let bytesDone = 0;
  let failed = 0;
  let lastError = '';

  if (todo.length === 0) {
    next.version = remote.version;
    saveLocalManifest(next);
    return report({ phase: 'done', done: 0, total: 0, bytesDone: 0, bytesTotal: 0 });
  }
  report({ phase: 'downloading', done, total: todo.length, bytesDone, bytesTotal });

  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const [path, entry] = todo[i++];
      try {
        const target = assetFile(path);
        const parent = new Directory(target.parentDirectory.uri);
        if (!parent.exists) parent.create({ intermediates: true, idempotent: true });
        await File.downloadFileAsync(joinUrl(serverUrl, `files/${path}`) + `?v=${entry.hash.slice(0, 12)}`, target, {
          idempotent: true,
        });
        next.files[path] = entry;
        bytesDone += entry.size;
      } catch (e: any) {
        failed++;
        lastError = `${path}: ${e?.message ?? e}`;
      }
      done++;
      if (done % 10 === 0) saveLocalManifest(next); // keep progress if the app is closed mid-download
      report({ phase: 'downloading', done, total: todo.length, bytesDone, bytesTotal });
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));

  if (!failed) next.version = remote.version;
  saveLocalManifest(next);
  return report(
    failed
      ? { phase: 'error', done, total: todo.length, bytesDone, bytesTotal, message: `${failed} file(s) failed. ${lastError}` }
      : { phase: 'done', done, total: todo.length, bytesDone, bytesTotal },
  );
}
