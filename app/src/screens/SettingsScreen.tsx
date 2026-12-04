import React from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { setBgmVolume } from '../audio/audio';
import { useStore } from '../state/store';
import { Label, Screen, Stepper } from '../ui/kit';
import { C } from '../ui/theme';

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { settings, updateSettings } = useStore();
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <Screen title="Settings" onBack={onBack}>
      <ScrollView contentContainerStyle={{ maxWidth: 560, alignSelf: 'center', width: '100%' }}>
        <Label style={{ marginTop: 8 }}>TEXT</Label>
        <Stepper label="Text speed" value={settings.textSpeed} display={settings.textSpeed === 0 ? 'Instant' : `${settings.textSpeed}/s`} step={15} min={0} max={150} onChange={(v) => updateSettings({ textSpeed: v })} />
        <Stepper label="Auto mode wait" value={settings.autoDelay} display={`${(settings.autoDelay / 1000).toFixed(1)}s`} step={200} min={200} max={5000} onChange={(v) => updateSettings({ autoDelay: v })} />
        <Stepper label="Text box opacity" value={settings.textBoxOpacity} display={pct(settings.textBoxOpacity)} step={0.05} min={0.3} max={1} onChange={(v) => updateSettings({ textBoxOpacity: v })} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>Skip unread text too</Text>
          <Switch value={settings.skipUnread} onValueChange={(v) => updateSettings({ skipUnread: v })} trackColor={{ true: C.accent }} />
        </View>
        <Label style={{ marginTop: 16 }}>SOUND</Label>
        <Stepper label="Music (BGM)" value={settings.bgmVolume} display={pct(settings.bgmVolume)} step={0.1} min={0} max={1} onChange={(v) => { updateSettings({ bgmVolume: v }); setBgmVolume(v); }} />
        <Stepper label="Sound effects" value={settings.seVolume} display={pct(settings.seVolume)} step={0.1} min={0} max={1} onChange={(v) => updateSettings({ seVolume: v })} />
      </ScrollView>
    </Screen>
  );
}
