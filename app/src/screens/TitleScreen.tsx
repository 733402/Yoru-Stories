import Constants from 'expo-constants';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../state/store';
import { Btn } from '../ui/kit';
import { C, formatBytes } from '../ui/theme';

export type Route = 'title' | 'story' | 'load' | 'settings' | 'account';

export function TitleScreen({ go, onContinue }: { go: (r: Route) => void; onContinue: () => void }) {
  const { saves, sync, user } = useStore();
  const inset = useSafeAreaInsets();
  const appName = Constants.expoConfig?.name ?? 'Yoru Stories';

  let status = '';
  let progress: number | null = null;
  if (sync) {
    switch (sync.phase) {
      case 'checking': status = 'Checking for new content…'; break;
      case 'downloading':
        status = `Downloading ${sync.done}/${sync.total} · ${formatBytes(sync.bytesDone)} / ${formatBytes(sync.bytesTotal)}`;
        progress = sync.bytesTotal ? sync.bytesDone / sync.bytesTotal : sync.done / Math.max(1, sync.total);
        break;
      case 'done': status = sync.total ? `Downloaded ${sync.total} new file(s)` : 'Content is up to date'; break;
      case 'offline': status = 'Offline — playing with downloaded content'; break;
      case 'error': status = `Some downloads failed — will retry next launch`; break;
      case 'no-server': status = 'No server set — using built-in story (Account → Server)'; break;
    }
  }

  return (
    <View style={[styles.root, { paddingLeft: inset.left + 32, paddingRight: inset.right + 32 }]}>
      <View style={styles.left}>
        <Text style={styles.kicker}>a fan visual novel</Text>
        <Text style={styles.title}>{appName}</Text>
        <Text style={styles.sub}>{user ? `Signed in as ${user}` : 'Playing as guest'}</Text>
      </View>
      <View style={styles.menu}>
        {saves.auto && <Btn label="Continue" kind="primary" onPress={onContinue} />}
        <Btn label="Story" kind={saves.auto ? 'normal' : 'primary'} onPress={() => go('story')} />
        <Btn label="Load" onPress={() => go('load')} />
        <Btn label="Settings" onPress={() => go('settings')} />
        <Btn label="Account & Downloads" onPress={() => go('account')} />
      </View>
      <View style={[styles.status, { bottom: inset.bottom + 10, left: inset.left + 32, right: inset.right + 32 }]}>
        {progress != null && (
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        )}
        <Text style={styles.statusText}>{status}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center' },
  left: { flex: 1 },
  kicker: { color: C.muted, letterSpacing: 4, fontSize: 12, textTransform: 'uppercase' },
  title: { color: C.text, fontSize: 44, fontWeight: '900', marginVertical: 6 },
  sub: { color: C.accent, fontSize: 14 },
  menu: { width: 260, gap: 10 },
  status: { position: 'absolute' },
  statusText: { color: C.muted, fontSize: 12 },
  bar: { height: 4, backgroundColor: C.panel, borderRadius: 2, marginBottom: 6, overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: C.accent },
});
