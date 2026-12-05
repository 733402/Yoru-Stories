// Downloaded assets live in <Documents>/vn-assets and stay there, so the app works offline.
// The local manifest records which version (hash) of each file is on the device.
import { Directory, File, Paths } from 'expo-file-system';
import { BUNDLED_FILES } from '../bundled/content.generated';

export interface ManifestEntry {
  hash: string;
  size: number;
}
export interface Manifest {
  version: string;
  files: Record<string, ManifestEntry>;
}

export const ROOT = new Directory(Paths.document, 'vn-assets');
const MANIFEST_FILE = new File(Paths.document, 'vn-assets-manifest.json');

let manifest: Manifest = { version: '', files: {} };
let loaded = false;

export function ensureRoot() {
  if (!ROOT.exists) ROOT.create({ intermediates: true, idempotent: true });
}

export function loadLocalManifest(): Manifest {
  if (loaded) return manifest;
  loaded = true;
  try {
    if (MANIFEST_FILE.exists) manifest = JSON.parse(MANIFEST_FILE.textSync());
  } catch {
    manifest = { version: '', files: {} };
  }
  return manifest;
}

export function saveLocalManifest(m: Manifest) {
  manifest = m;
  loaded = true;
  MANIFEST_FILE.write(JSON.stringify(m));
}

export function assetFile(path: string): File {
  return new File(ROOT, ...path.split('/'));
}

export function hasAsset(path: string): boolean {
  return !!loadLocalManifest().files[path];
}

/** file:// URI of a downloaded asset, or null if it is not on the device. */
export function assetUri(path: string | null | undefined): string | null {
  if (!path || !hasAsset(path)) return null;
  return assetFile(path).uri;
}

/**
 * Find an asset by short name. "kanade_room" in folder "backgrounds" matches
 * backgrounds/kanade_room.png, .jpg, .webp ... If not found there, the key is tried as a path from the content root.
 */
export function resolveAsset(folder: string, key: string | null | undefined): string | null {
  if (!key) return null;
  const files = loadLocalManifest().files;
  // Try "<folder>/<key>" first, then "<key>" as a path from the content root; with or without extension.
  for (const base of [`${folder}/${key}`, key]) {
    if (files[base]) return assetFile(base).uri;
    const prefix = `${base}.`;
    for (const p in files) if (p.startsWith(prefix)) return assetFile(p).uri;
  }
  return null;
}

/** Text content: downloaded copy first, then the copy bundled inside the app. */
export function readText(path: string): string | null {
  if (hasAsset(path)) {
    try {
      return assetFile(path).textSync();
    } catch {
      // fall through to the bundled copy
    }
  }
  return BUNDLED_FILES[path] ?? null;
}

/** Downloaded image files inside a folder, in natural name order (2.png before 10.png). */
export function listImages(folder: string): string[] {
  const prefix = folder.replace(/\/*$/, '/');
  return Object.keys(loadLocalManifest().files)
    .filter((p) => p.startsWith(prefix) && /\.(png|jpe?g|webp)$/i.test(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

export function downloadedStats() {
  const files = Object.values(loadLocalManifest().files);
  return { count: files.length, bytes: files.reduce((a, f) => a + f.size, 0) };
}

/** Removes all downloaded assets. They will be downloaded again on the next sync. */
export function clearAssets() {
  if (ROOT.exists) ROOT.delete();
  saveLocalManifest({ version: '', files: {} });
  ensureRoot();
}
