// Local saves (always) + cloud backup to your server (when logged in).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteRemoteSave, getSession, listRemoteSaves, putRemoteSave } from '../net/api';
import { GameState } from '../story/types';

export const SAVE_SLOTS = ['quick', 'auto', ...Array.from({ length: 12 }, (_, i) => `slot-${i + 1}`)];

export interface SaveEntry {
  slot: string;
  updatedAt: number;
  seriesTitle: string;
  chapterTitle: string;
  preview: string;
  state: GameState;
}

export interface SystemData {
  updatedAt: number;
  /** chapterId -> list of line indexes already read (used by Skip) */
  read: Record<string, number[]>;
  completed: string[];
  /** "chapterId:endingId" -> ending title */
  endings: Record<string, string>;
  /** flags carried between chapters */
  flags: Record<string, string>;
}

export interface Settings {
  serverUrl: string;
  textSpeed: number; // characters per second, 0 = instant
  autoDelay: number; // ms after a line finishes
  bgmVolume: number; // 0..1
  seVolume: number; // 0..1
  skipUnread: boolean;
  textBoxOpacity: number; // 0..1
}

const K_SAVES = 'vn.saves';
const K_SYSTEM = 'vn.system';
const K_SETTINGS = 'vn.settings';

export const DEFAULT_SETTINGS = (serverUrl: string): Settings => ({
  serverUrl,
  textSpeed: 45,
  autoDelay: 1400,
  bgmVolume: 0.6,
  seVolume: 0.8,
  skipUnread: false,
  textBoxOpacity: 0.85,
});

export const EMPTY_SYSTEM: SystemData = { updatedAt: 0, read: {}, completed: [], endings: {}, flags: {} };

async function getJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const s = await AsyncStorage.getItem(key);
    return s ? { ...fallback, ...JSON.parse(s) } : fallback;
  } catch {
    return fallback;
  }
}

export const loadSaves = () => getJson<Record<string, SaveEntry>>(K_SAVES, {});
export const storeSaves = (s: Record<string, SaveEntry>) => AsyncStorage.setItem(K_SAVES, JSON.stringify(s));
export const loadSystem = () => getJson<SystemData>(K_SYSTEM, EMPTY_SYSTEM);
export const storeSystem = (s: SystemData) => AsyncStorage.setItem(K_SYSTEM, JSON.stringify(s));
export const loadSettings = (serverUrl: string) => getJson<Settings>(K_SETTINGS, DEFAULT_SETTINGS(serverUrl));
export const storeSettings = (s: Settings) => AsyncStorage.setItem(K_SETTINGS, JSON.stringify(s));

export function mergeSystem(a: SystemData, b: SystemData): SystemData {
  const read: Record<string, number[]> = { ...a.read };
  for (const [ch, lines] of Object.entries(b.read ?? {})) {
    read[ch] = Array.from(new Set([...(read[ch] ?? []), ...lines])).sort((x, y) => x - y);
  }
  const newer = (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
  const older = newer === a ? b : a;
  return {
    updatedAt: Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0),
    read,
    completed: Array.from(new Set([...(a.completed ?? []), ...(b.completed ?? [])])),
    endings: { ...(a.endings ?? {}), ...(b.endings ?? {}) },
    flags: { ...(older.flags ?? {}), ...(newer.flags ?? {}) },
  };
}

export interface CloudResult {
  saves: Record<string, SaveEntry>;
  system: SystemData;
  uploaded: number;
  downloaded: number;
}

/**
 * Two-way sync: for each slot the newest copy wins; system data (read lines, endings,
 * completed chapters) is merged so nothing is lost.
 */
export async function cloudSync(
  server: string,
  localSaves: Record<string, SaveEntry>,
  localSystem: SystemData,
): Promise<CloudResult> {
  const remote = await listRemoteSaves(server);
  const saves = { ...localSaves };
  let system = localSystem;
  let uploaded = 0;
  let downloaded = 0;
  const seen = new Set<string>();

  for (const r of remote) {
    seen.add(r.slot);
    if (r.slot === 'system') {
      system = mergeSystem(localSystem, r.data as SystemData);
      continue;
    }
    const l = saves[r.slot];
    if (!l || r.updatedAt > l.updatedAt) {
      saves[r.slot] = r.data as SaveEntry;
      downloaded++;
    } else if (l.updatedAt > r.updatedAt) {
      await putRemoteSave(server, l.slot, l.updatedAt, l);
      uploaded++;
    }
  }
  for (const l of Object.values(saves)) {
    if (!seen.has(l.slot)) {
      await putRemoteSave(server, l.slot, l.updatedAt, l);
      uploaded++;
    }
  }
  system = { ...system, updatedAt: Math.max(system.updatedAt, Date.now()) };
  await putRemoteSave(server, 'system', system.updatedAt, system);
  await Promise.all([storeSaves(saves), storeSystem(system)]);
  return { saves, system, uploaded, downloaded };
}

/** Fire-and-forget upload of one slot after saving, if logged in. */
export async function backupSlot(server: string, entry: SaveEntry) {
  if (!(await getSession())) return;
  try {
    await putRemoteSave(server, entry.slot, entry.updatedAt, entry);
  } catch {
    // offline — the next full sync will upload it
  }
}

export async function removeRemoteSlot(server: string, slot: string) {
  if (!(await getSession())) return;
  try {
    await deleteRemoteSave(server, slot);
  } catch {
    // ignore
  }
}
