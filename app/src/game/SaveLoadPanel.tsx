import React, { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SAVE_SLOTS, SaveEntry } from '../save/saves';
import { useStore } from '../state/store';
import { Btn } from '../ui/kit';
import { C, formatDate } from '../ui/theme';

const SLOT_NAME = (s: string) => (s === 'auto' ? 'Auto' : s === 'quick' ? 'Quick' : `Slot ${s.replace('slot-', '')}`);

export function SaveLoadPanel({
  mode,
  onClose,
  onSave,
  onLoad,
}: {
  mode: 'save' | 'load';
  onClose: () => void;
  onSave?: (slot: string) => void;
  onLoad: (s: SaveEntry) => void;
}) {
  const { saves, deleteSave, user } = useStore();
  const [flash, setFlash] = useState<string | null>(null);
  const slots = mode === 'save' ? SAVE_SLOTS.filter((s) => s !== 'auto') : SAVE_SLOTS;

  const press = (slot: string) => {
    const existing = saves[slot];
    if (mode === 'load') {
      if (existing) onLoad(existing);
      return;
    }
    const doSave = () => {
      onSave?.(slot);
      setFlash(slot);
      setTimeout(() => setFlash(null), 900);
    };
    if (existing) Alert.alert('Overwrite?', `Replace the save in ${SLOT_NAME(slot)}?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Overwrite', onPress: doSave }]);
    else doSave();
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.head}>
        <Text style={styles.title}>{mode === 'save' ? 'Save' : 'Load'}</Text>
        <Text style={styles.hint}>{user ? `☁ Backed up to your account (${user})` : 'Saved on this device only. Log in from Account to back up.'}</Text>
        <Btn label="Close" small onPress={onClose} />
      </View>
      <FlatList
        data={slots}
        numColumns={2}
        keyExtractor={(s) => s}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
        renderItem={({ item: slot }) => {
          const s = saves[slot];
          return (
            <Pressable
              onPress={() => press(slot)}
              onLongPress={() =>
                s &&
                Alert.alert('Delete save?', SLOT_NAME(slot), [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteSave(slot) },
                ])
              }
              style={({ pressed }) => [styles.slot, pressed && { borderColor: C.accent }, flash === slot && { backgroundColor: C.accentSoft }, mode === 'load' && !s && { opacity: 0.4 }]}
            >
              <Text style={styles.slotName}>{SLOT_NAME(slot)}</Text>
              {s ? (
                <>
                  <Text style={styles.chapter} numberOfLines={1}>{s.seriesTitle} · {s.chapterTitle}</Text>
                  <Text style={styles.preview} numberOfLines={1}>{s.preview}</Text>
                  <Text style={styles.date}>{formatDate(s.updatedAt)}</Text>
                </>
              ) : (
                <Text style={styles.empty}>— empty —</Text>
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  title: { color: C.text, fontSize: 20, fontWeight: '700' },
  hint: { color: C.muted, fontSize: 12, flex: 1 },
  slot: { flex: 1, backgroundColor: C.panel, borderRadius: 12, borderWidth: 1, borderColor: C.panelBorder, padding: 12, minHeight: 86 },
  slotName: { color: C.accent, fontWeight: '800', fontSize: 13, marginBottom: 4 },
  chapter: { color: C.text, fontSize: 14, fontWeight: '600' },
  preview: { color: C.muted, fontSize: 13, marginTop: 2 },
  date: { color: C.muted, fontSize: 11, marginTop: 4 },
  empty: { color: C.muted, fontSize: 13, marginTop: 8 },
});
