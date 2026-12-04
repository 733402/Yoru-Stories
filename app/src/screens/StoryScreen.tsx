// Series list on the left, chapters of the selected series on the right.
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { assetUri } from '../assets/localAssets';
import { useStore } from '../state/store';
import { isUnlocked } from '../story/library';
import { Screen } from '../ui/kit';
import { C } from '../ui/theme';

export function StoryScreen({ onBack, onPlay }: { onBack: () => void; onPlay: (seriesId: string, chapterId: string) => void }) {
  const { library, system } = useStore();
  const [selected, setSelected] = useState(library.series[0]?.id);
  const series = library.series.find((s) => s.id === selected) ?? library.series[0];

  if (!series) {
    return (
      <Screen title="Story" onBack={onBack}>
        <Text style={{ color: C.muted }}>No stories yet. Check your server under Account & Downloads.</Text>
      </Screen>
    );
  }

  const done = series.chapters.filter((c) => system.completed.includes(c.id)).length;
  const endings = Object.entries(system.endings).filter(([k]) => series.chapters.some((c) => k.startsWith(c.id + ':')));

  return (
    <Screen title="Story" onBack={onBack}>
      <View style={styles.cols}>
        <ScrollView style={styles.seriesCol} contentContainerStyle={{ gap: 10 }}>
          {library.series.map((s) => {
            const cover = assetUri(s.cover);
            const active = s.id === series.id;
            return (
              <Pressable key={s.id} onPress={() => setSelected(s.id)} style={[styles.seriesCard, active && { borderColor: s.color ?? C.accent }]}>
                {cover ? (
                  <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" />
                ) : (
                  <View style={[styles.cover, { backgroundColor: (s.color ?? C.accent) + '55' }]} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.seriesTitle} numberOfLines={2}>{s.title}</Text>
                  {s.subtitle ? <Text style={styles.seriesSub} numberOfLines={2}>{s.subtitle}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ flex: 1 }}>
          <View style={styles.seriesHead}>
            <Text style={styles.bigTitle}>{series.title}</Text>
            <Text style={styles.progress}>
              {done}/{series.chapters.length} chapters{endings.length ? ` · ${endings.length} ending${endings.length > 1 ? 's' : ''} seen` : ''}
            </Text>
          </View>
          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
            {series.chapters.map((c, i) => {
              const unlocked = isUnlocked(c, system.completed);
              const complete = system.completed.includes(c.id);
              const seen = Object.entries(system.endings).filter(([k]) => k.startsWith(c.id + ':')).map(([, v]) => v);
              return (
                <Pressable
                  key={c.id}
                  disabled={!unlocked}
                  onPress={() => onPlay(series.id, c.id)}
                  style={({ pressed }) => [styles.chapter, pressed && { borderColor: C.accent }, !unlocked && { opacity: 0.4 }]}
                >
                  <Text style={[styles.num, { color: series.color ?? C.accent }]}>{String(i + 1).padStart(2, '0')}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chTitle}>{unlocked ? c.title : '???'}</Text>
                    {unlocked && c.summary ? <Text style={styles.chSum} numberOfLines={1}>{c.summary}</Text> : null}
                    {seen.length > 0 && <Text style={styles.endings}>★ {seen.join(' · ')}</Text>}
                  </View>
                  <Text style={styles.badge}>{!unlocked ? '🔒' : complete ? '✓' : 'NEW'}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cols: { flex: 1, flexDirection: 'row', gap: 16 },
  seriesCol: { width: 240, flexGrow: 0 },
  seriesCard: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 8, borderRadius: 12, backgroundColor: C.panel, borderWidth: 2, borderColor: 'transparent' },
  cover: { width: 56, height: 56, borderRadius: 8 },
  seriesTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
  seriesSub: { color: C.muted, fontSize: 12 },
  seriesHead: { marginBottom: 8 },
  bigTitle: { color: C.text, fontSize: 22, fontWeight: '800' },
  progress: { color: C.muted, fontSize: 13 },
  chapter: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 12, backgroundColor: C.panel, borderWidth: 1, borderColor: C.panelBorder },
  num: { fontSize: 22, fontWeight: '900', width: 34 },
  chTitle: { color: C.text, fontSize: 16, fontWeight: '700' },
  chSum: { color: C.muted, fontSize: 13, marginTop: 2 },
  endings: { color: C.accent, fontSize: 12, marginTop: 4 },
  badge: { color: C.muted, fontWeight: '800', fontSize: 13 },
});
