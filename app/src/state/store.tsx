import Constants from 'expo-constants';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadLocalManifest } from '../assets/localAssets';
import { syncAssets, SyncProgress } from '../assets/sync';
import { getSession } from '../net/api';
import {
  backupSlot,
  cloudSync,
  EMPTY_SYSTEM,
  loadSaves,
  loadSettings,
  loadSystem,
  removeRemoteSlot,
  SaveEntry,
  Settings,
  storeSaves,
  storeSettings,
  storeSystem,
  SystemData,
} from '../save/saves';
import { loadLibrary } from '../story/library';
import { Library } from '../story/types';

const DEFAULT_SERVER: string = (Constants.expoConfig?.extra as any)?.serverUrl ?? '';

interface Store {
  ready: boolean;
  library: Library;
  settings: Settings;
  system: SystemData;
  saves: Record<string, SaveEntry>;
  sync: SyncProgress | null;
  user: string | null;
  setUser: (u: string | null) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  updateSystem: (fn: (s: SystemData) => SystemData) => void;
  writeSave: (entry: SaveEntry) => void;
  deleteSave: (slot: string) => void;
  runAssetSync: () => Promise<void>;
  runCloudSync: () => Promise<string>;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [library, setLibrary] = useState<Library>({ series: [], characters: {} });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [system, setSystem] = useState<SystemData>(EMPTY_SYSTEM);
  const [saves, setSaves] = useState<Record<string, SaveEntry>>({});
  const [sync, setSync] = useState<SyncProgress | null>(null);
  const [user, setUser] = useState<string | null>(null);
  const systemRef = useRef(system);
  const savesRef = useRef(saves);
  const settingsRef = useRef<Settings | null>(null);
  systemRef.current = system;
  savesRef.current = saves;
  settingsRef.current = settings;

  // Persist system data at most every 1.5s (read-line tracking changes on every tap).
  const systemTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const updateSystem = useCallback((fn: (s: SystemData) => SystemData) => {
    setSystem((prev) => {
      const next = { ...fn(prev), updatedAt: Date.now() };
      systemRef.current = next;
      if (systemTimer.current) clearTimeout(systemTimer.current);
      systemTimer.current = setTimeout(() => storeSystem(systemRef.current), 1500);
      return next;
    });
  }, []);

  const runAssetSync = useCallback(async () => {
    const s = settingsRef.current;
    if (!s) return;
    const result = await syncAssets(s.serverUrl, setSync);
    if (result.phase === 'done' || result.phase === 'error') setLibrary(loadLibrary());
  }, []);

  const runCloudSync = useCallback(async () => {
    const s = settingsRef.current!;
    const r = await cloudSync(s.serverUrl, savesRef.current, systemRef.current);
    setSaves(r.saves);
    setSystem(r.system);
    return `Backed up ${r.uploaded}, restored ${r.downloaded}.`;
  }, []);

  useEffect(() => {
    (async () => {
      loadLocalManifest();
      const [st, sv, se, session] = await Promise.all([loadSettings(DEFAULT_SERVER), loadSaves(), loadSystem(), getSession()]);
      if (!st.serverUrl && DEFAULT_SERVER) st.serverUrl = DEFAULT_SERVER;
      settingsRef.current = st;
      setSettings(st);
      setSaves(sv);
      setSystem(se);
      setUser(session?.username ?? null);
      setLibrary(loadLibrary());
      setReady(true);
      // Background work: never blocks playing offline.
      runAssetSync().catch(() => {});
      if (session) {
        savesRef.current = sv;
        systemRef.current = se;
        runCloudSync().catch(() => {});
      }
    })();
  }, [runAssetSync, runCloudSync]);

  const value = useMemo<Store | null>(() => {
    if (!settings) return null;
    return {
      ready,
      library,
      settings,
      system,
      saves,
      sync,
      user,
      setUser,
      updateSettings: (patch) => {
        const next = { ...settings, ...patch };
        settingsRef.current = next;
        setSettings(next);
        storeSettings(next);
      },
      updateSystem,
      writeSave: (entry) => {
        setSaves((prev) => {
          const next = { ...prev, [entry.slot]: entry };
          storeSaves(next);
          return next;
        });
        backupSlot(settings.serverUrl, entry);
      },
      deleteSave: (slot) => {
        setSaves((prev) => {
          const next = { ...prev };
          delete next[slot];
          storeSaves(next);
          return next;
        });
        removeRemoteSlot(settings.serverUrl, slot);
      },
      runAssetSync,
      runCloudSync,
    };
  }, [ready, library, settings, system, saves, sync, user, updateSystem, runAssetSync, runCloudSync]);

  if (!value) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
