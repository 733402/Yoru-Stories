import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { clearAssets, downloadedStats } from '../assets/localAssets';
import { clearSession, login } from '../net/api';
import { useStore } from '../state/store';
import { Btn, Label, Row, Screen } from '../ui/kit';
import { C, formatBytes } from '../ui/theme';

export function AccountScreen({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { settings, user, sync } = store;
  const [server, setServer] = useState(settings.serverUrl);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const stats = downloadedStats();

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (r) setMsg(r);
    } catch (e: any) {
      setMsg(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const saveServer = () => {
    const url = server.trim().replace(/\/+$/, '');
    store.updateSettings({ serverUrl: url });
    setServer(url);
    setMsg('Server saved. Checking for content…');
    setTimeout(() => store.runAssetSync(), 50);
  };

  const auth = (register: boolean) =>
    run(async () => {
      if (!username || !password) return 'Enter a username and password.';
      const url = server.trim().replace(/\/+$/, '');
      if (url !== settings.serverUrl) store.updateSettings({ serverUrl: url });
      const name = await login(url, username.trim(), password, register);
      store.setUser(name);
      setPassword('');
      const r = await store.runCloudSync();
      return `Welcome, ${name}! ${r}`;
    });

  return (
    <Screen title="Account & Downloads" onBack={onBack} right={busy ? <ActivityIndicator color={C.accent} /> : null}>
      <ScrollView contentContainerStyle={styles.cols}>
        <View style={styles.col}>
          <Label>SERVER</Label>
          <TextInput
            style={styles.input}
            value={server}
            onChangeText={setServer}
            placeholder="https://your-vps.example.com"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Btn label="Save server" small onPress={saveServer} disabled={server.trim() === settings.serverUrl} />

          <Label style={{ marginTop: 18 }}>DOWNLOADED CONTENT</Label>
          <Text style={styles.info}>{stats.count} files · {formatBytes(stats.bytes)} stored on this device</Text>
          <Text style={styles.info}>Downloaded files stay on your device and work offline.</Text>
          {sync?.phase === 'downloading' && <Text style={styles.info}>Downloading {sync.done}/{sync.total}…</Text>}
          {sync?.phase === 'error' && <Text style={[styles.info, { color: C.danger }]}>{sync.message}</Text>}
          {sync?.phase === 'offline' && <Text style={styles.info}>Last check: offline</Text>}
          <Row style={{ marginTop: 6 }}>
            <Btn label="Check for updates" small onPress={() => run(async () => { await store.runAssetSync(); return 'Content check finished.'; })} />
            <Btn
              label="Re-download all"
              small
              kind="danger"
              onPress={() =>
                Alert.alert('Re-download everything?', 'This deletes downloaded files and downloads them again. Your saves are not affected.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Re-download', style: 'destructive', onPress: () => { clearAssets(); store.runAssetSync(); } },
                ])
              }
            />
          </Row>
        </View>

        <View style={styles.col}>
          <Label>ACCOUNT (cloud backup of saves)</Label>
          {user ? (
            <>
              <Text style={styles.big}>Signed in as {user}</Text>
              <Text style={styles.info}>Saves back up automatically when you save. Use Sync to merge with other devices.</Text>
              <Row style={{ marginTop: 8 }}>
                <Btn label="Sync now" kind="primary" small onPress={() => run(store.runCloudSync)} />
                <Btn label="Log out" small onPress={() => run(async () => { await clearSession(); store.setUser(null); return 'Logged out. Your saves stay on this device.'; })} />
              </Row>
            </>
          ) : (
            <>
              <TextInput style={styles.input} value={username} onChangeText={setUsername} placeholder="Username" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} />
              <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Password (8+ characters)" placeholderTextColor={C.muted} secureTextEntry />
              <Row>
                <Btn label="Log in" kind="primary" small onPress={() => auth(false)} disabled={busy} />
                <Btn label="Create account" small onPress={() => auth(true)} disabled={busy} />
              </Row>
              <Text style={[styles.info, { marginTop: 8 }]}>An account is optional. Without one, saves stay on this device.</Text>
            </>
          )}
          {msg && <Text style={[styles.info, { color: C.text, marginTop: 12 }]}>{msg}</Text>}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', gap: 24, flexWrap: 'wrap' },
  col: { flex: 1, minWidth: 280, gap: 8 },
  input: { backgroundColor: C.panel, color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.panelBorder, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  info: { color: C.muted, fontSize: 13 },
  big: { color: C.text, fontSize: 17, fontWeight: '700' },
});
