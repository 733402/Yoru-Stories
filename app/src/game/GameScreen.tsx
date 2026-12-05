import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playBgm, playSe, stopBgm } from '../audio/audio';
import { advance, choose, findCharacter, start, StepResult } from '../engine/engine';
import { SaveEntry } from '../save/saves';
import { useStore } from '../state/store';
import { findChapter, loadScript } from '../story/library';
import { GameState, Script } from '../story/types';
import { Btn } from '../ui/kit';
import { C } from '../ui/theme';
import { SaveLoadPanel } from './SaveLoadPanel';
import { Stage } from './Stage';

export type GameStart = { kind: 'new'; seriesId: string; chapterId: string } | { kind: 'load'; save: SaveEntry };

interface Props {
  start: GameStart;
  onExit: () => void;
  onStart: (s: GameStart) => void;
}

type Overlay = 'none' | 'log' | 'menu' | 'save' | 'load';
const FONT = { small: 14, normal: 18, big: 25 };

export function GameScreen({ start: startInfo, onExit, onStart }: Props) {
  const store = useStore();
  const { library, settings, system } = store;
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();

  const chapterId = startInfo.kind === 'new' ? startInfo.chapterId : startInfo.save.state.chapterId;
  const found = findChapter(library, chapterId);
  const [error, setError] = useState<string | null>(null);
  const script = useMemo<Script | null>(() => {
    if (!found) return null;
    try {
      return loadScript(found.chapter);
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return null;
    }
  }, [found?.chapter]);

  const [game, setGame] = useState<GameState | null>(null);
  const [shown, setShown] = useState(0);
  const [auto, setAuto] = useState(false);
  const [skip, setSkip] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [hideUI, setHideUI] = useState(false);
  const gameRef = useRef<GameState | null>(null);
  gameRef.current = game;
  const linesSinceSave = useRef(0);

  // ---- saving
  const snapshot = useCallback(
    (slot: string, st = gameRef.current): SaveEntry | null => {
      if (!st || !found) return null;
      return {
        slot,
        updatedAt: Date.now(),
        seriesTitle: found.series.title,
        chapterTitle: found.chapter.title,
        preview: st.finished ? '(chapter finished)' : st.choice ? '(choice)' : `${st.speaker ? st.speaker + ': ' : ''}${st.text}`,
        state: st,
      };
    },
    [found],
  );
  const autosave = useCallback(() => {
    const e = snapshot('auto');
    if (e) store.writeSave(e);
    linesSinceSave.current = 0;
  }, [snapshot, store]);

  // ---- applying engine results
  const apply = useCallback(
    (r: StepResult) => {
      setGame(r.state);
      setShown(0);
      r.se.forEach((k) => playSe(k, settings.seVolume));
      if (r.lineKey) {
        const pc = r.state.pc;
        const ch = r.state.chapterId;
        if (!(system.read[ch] ?? []).includes(pc)) {
          store.updateSystem((s) => ({ ...s, read: { ...s.read, [ch]: [...(s.read[ch] ?? []), pc] } }));
        }
      }
      if (r.state.finished) {
        const f = r.state.finished;
        store.updateSystem((s) => ({
          ...s,
          completed: s.completed.includes(r.state.chapterId) ? s.completed : [...s.completed, r.state.chapterId],
          flags: { ...s.flags, ...r.state.flags },
          endings: f.endingId ? { ...s.endings, [`${r.state.chapterId}:${f.endingId}`]: f.endingTitle ?? f.endingId } : s.endings,
        }));
        setAuto(false);
        setSkip(false);
        const e = snapshot('auto', r.state);
        if (e) store.writeSave(e);
      } else if (r.state.choice) {
        setSkip(false);
        const e = snapshot('auto', r.state);
        if (e) store.writeSave(e);
      } else if (++linesSinceSave.current >= 15) {
        const e = snapshot('auto', r.state);
        if (e) store.writeSave(e);
        linesSinceSave.current = 0;
      }
      if (r.waitMs != null) {
        setWaiting(true);
        setTimeout(() => {
          setWaiting(false);
          const cur = gameRef.current;
          if (cur && script) apply(advance(cur, script, library.characters));
        }, skip ? 0 : r.waitMs);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.seVolume, system.read, script, library.characters, snapshot, skip],
  );

  // ---- start / load
  useEffect(() => {
    if (!script || !found) return;
    try {
      if (startInfo.kind === 'load') {
        setGame(startInfo.save.state);
        setShown(Number.MAX_SAFE_INTEGER);
      } else {
        apply(start(found.series.id, script, library.characters, system.flags));
      }
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  // ---- audio
  useEffect(() => {
    if (game) playBgm(game.bgm, settings.bgmVolume);
  }, [game?.bgm, settings.bgmVolume]);
  useEffect(() => () => stopBgm(), []);

  // ---- autosave when the app goes to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && autosave());
    return () => sub.remove();
  }, [autosave]);

  // ---- typewriter
  const fullLen = game?.text.length ?? 0;
  const typing = shown < fullLen;
  useEffect(() => {
    if (!game || !typing) return;
    if (settings.textSpeed <= 0 || skip) {
      setShown(Number.MAX_SAFE_INTEGER);
      return;
    }
    const id = setInterval(() => setShown((n) => n + Math.max(1, Math.round(settings.textSpeed / 30))), 33);
    return () => clearInterval(id);
  }, [game, typing, settings.textSpeed, skip]);

  const next = useCallback(() => {
    const cur = gameRef.current;
    if (!cur || !script || waiting) return;
    if (cur.finished || cur.choice) return;
    apply(advance(cur, script, library.characters));
  }, [script, waiting, apply, library.characters]);

  // ---- auto mode
  useEffect(() => {
    if (!auto || !game || typing || waiting || game.choice || game.finished || overlay !== 'none') return;
    const t = setTimeout(next, settings.autoDelay + game.text.length * 25);
    return () => clearTimeout(t);
  }, [auto, game, typing, waiting, overlay, next, settings.autoDelay]);

  // ---- skip mode (stops at unread lines unless "skip unread" is on)
  useEffect(() => {
    if (!skip || !game || waiting || game.choice || game.finished || overlay !== 'none') return;
    const t = setTimeout(() => {
      const cur = gameRef.current;
      if (!cur || !script) return;
      const nextRes = advance(cur, script, library.characters);
      const nextRead = nextRes.lineKey == null || (system.read[cur.chapterId] ?? []).includes(nextRes.state.pc);
      if (!nextRead && !settings.skipUnread) {
        setSkip(false);
      }
      apply(nextRes);
    }, 60);
    return () => clearTimeout(t);
  }, [skip, game, waiting, overlay, system.read, settings.skipUnread, script, library.characters, apply]);

  const onTap = () => {
    if (overlay !== 'none') return;
    if (hideUI) return setHideUI(false);
    if (skip) return setSkip(false);
    if (typing) return setShown(Number.MAX_SAFE_INTEGER);
    next();
  };

  const exit = () => {
    autosave();
    onExit();
  };

  if (error || !found) {
    return (
      <View style={[styles.center, { backgroundColor: C.bg }]}>
        <Text style={styles.errTitle}>Can't open this chapter</Text>
        <Text style={styles.errText}>{error ?? `Chapter "${chapterId}" isn't in the story list.`}</Text>
        <Btn label="Back" onPress={onExit} />
      </View>
    );
  }
  if (!game) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  const speakerDef = findCharacter(library.characters, game.speaker);
  const nextChapter = found.series.chapters[found.index + 1];
  const visibleText = game.text.slice(0, shown);
  const boxBg = `rgba(16,12,30,${settings.textBoxOpacity})`;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onTap}>
        <Stage bg={game.bg} panel={game.panel ?? null} image={game.image ?? null} chars={game.chars} characters={library.characters} speakerId={speakerDef?.id} width={width} height={height} />
      </Pressable>

      {/* toolbar */}
      {!hideUI && !game.finished && (
        <View style={[styles.toolbar, { top: inset.top + 6, right: inset.right + 10 }]}>
          <Tool label="AUTO" active={auto} onPress={() => { setAuto(!auto); setSkip(false); }} />
          <Tool label="SKIP" active={skip} onPress={() => { setSkip(!skip); setAuto(false); }} />
          <Tool label="LOG" onPress={() => setOverlay('log')} />
          <Tool label="SAVE" onPress={() => setOverlay('save')} />
          <Tool label="LOAD" onPress={() => setOverlay('load')} />
          <Tool label="HIDE" onPress={() => setHideUI(true)} />
          <Tool label="≡" onPress={() => setOverlay('menu')} />
        </View>
      )}

      {/* text box */}
      {!hideUI && !game.finished && !waiting && game.text !== '' && (
        <Pressable
          onPress={onTap}
          style={[styles.box, { left: inset.left + 14, right: inset.right + 14, bottom: Math.max(inset.bottom, 10), backgroundColor: boxBg }]}
        >
          {game.speaker ? (
            <View style={[styles.nameTag, { backgroundColor: speakerDef?.color ?? C.accent }]}>
              <Text style={styles.name}>{game.speaker}</Text>
            </View>
          ) : null}
          <Text style={[styles.text, { fontSize: FONT[game.size], lineHeight: FONT[game.size] * 1.45 }, !game.speaker && styles.narration]}>
            {visibleText}
          </Text>
          {!typing && <Text style={styles.caret}>▼</Text>}
        </Pressable>
      )}

      {/* choices */}
      {game.choice && overlay === 'none' && !hideUI && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: '#0008' }]}>
          {game.choice.map((o, i) => (
            <Pressable
              key={i}
              onPress={() => script && apply(choose(game, script, library.characters, i))}
              style={({ pressed }) => [styles.choice, pressed && { backgroundColor: C.accent }]}
            >
              <Text style={styles.choiceText}>{o.text}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* chapter end */}
      {game.finished && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: '#000b' }]}>
          <Text style={styles.endSmall}>{found.series.title}</Text>
          <Text style={styles.endTitle}>{found.chapter.title}</Text>
          <Text style={styles.endSmall}>Complete</Text>
          {game.finished.endingTitle ? <Text style={styles.ending}>Ending: {game.finished.endingTitle}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
            <Btn label="Story Select" onPress={exit} />
            {nextChapter && (
              <Btn label="Next Chapter ›" kind="primary" onPress={() => onStart({ kind: 'new', seriesId: found.series.id, chapterId: nextChapter.id })} />
            )}
          </View>
        </View>
      )}

      {/* overlays */}
      {overlay === 'log' && (
        <View style={[StyleSheet.absoluteFill, styles.overlay, { paddingLeft: inset.left + 20, paddingRight: inset.right + 20 }]}>
          <View style={styles.overlayHead}>
            <Text style={styles.overlayTitle}>Log</Text>
            <Btn label="Close" small onPress={() => setOverlay('none')} />
          </View>
          <ScrollView ref={(r) => { r?.scrollToEnd({ animated: false }); }}>
            {game.backlog.map((b, i) => (
              <View key={i} style={styles.logRow}>
                {b.speaker ? <Text style={[styles.logName, { color: findCharacter(library.characters, b.speaker)?.color ?? C.accent }]}>{b.speaker}</Text> : null}
                <Text style={[styles.logText, !b.speaker && { color: C.muted, fontStyle: 'italic' }]}>{b.text}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
      {(overlay === 'save' || overlay === 'load') && (
        <View style={[StyleSheet.absoluteFill, styles.overlay, { paddingLeft: inset.left + 20, paddingRight: inset.right + 20 }]}>
          <SaveLoadPanel
            mode={overlay}
            onClose={() => setOverlay('none')}
            onSave={(slot) => {
              const e = snapshot(slot);
              if (e) store.writeSave(e);
            }}
            onLoad={(save) => {
              setOverlay('none');
              onStart({ kind: 'load', save });
            }}
          />
        </View>
      )}
      {overlay === 'menu' && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: '#000a' }]}>
          <View style={styles.menu}>
            <Btn label="Quick Save" onPress={() => { const e = snapshot('quick'); if (e) store.writeSave(e); setOverlay('none'); }} />
            <Btn label="Quick Load" disabled={!store.saves.quick} onPress={() => { setOverlay('none'); onStart({ kind: 'load', save: store.saves.quick }); }} />
            <Btn label="Back to Title" kind="danger" onPress={exit} />
            <Btn label="Resume" kind="primary" onPress={() => setOverlay('none')} />
          </View>
        </View>
      )}
    </View>
  );
}

function Tool({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={[styles.tool, active && { backgroundColor: C.accent }]}>
      <Text style={styles.toolText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  errTitle: { color: C.text, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  errText: { color: C.muted, fontSize: 14, marginBottom: 20, textAlign: 'center' },
  toolbar: { position: 'absolute', flexDirection: 'row', gap: 6 },
  tool: { backgroundColor: '#00000080', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8 },
  toolText: { color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  box: { position: 'absolute', minHeight: 110, borderRadius: 14, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 16, borderWidth: 1, borderColor: '#ffffff22' },
  nameTag: { position: 'absolute', top: -16, left: 18, paddingHorizontal: 16, paddingVertical: 5, borderRadius: 8 },
  name: { color: '#fff', fontWeight: '800', fontSize: 16, textShadowColor: '#0006', textShadowRadius: 3 },
  text: { color: C.text },
  narration: { color: '#e4ddf5', fontStyle: 'italic' },
  caret: { position: 'absolute', right: 16, bottom: 8, color: C.muted, fontSize: 12 },
  choice: { minWidth: 360, maxWidth: '80%', paddingVertical: 14, paddingHorizontal: 24, marginVertical: 7, borderRadius: 12, backgroundColor: '#1d1830ee', borderWidth: 1, borderColor: C.accent },
  choiceText: { color: C.text, fontSize: 17, textAlign: 'center', fontWeight: '600' },
  endSmall: { color: C.muted, fontSize: 14, letterSpacing: 2 },
  endTitle: { color: C.text, fontSize: 26, fontWeight: '800', marginVertical: 6, textAlign: 'center' },
  ending: { color: C.accent, fontSize: 18, fontWeight: '700', marginTop: 10 },
  overlay: { backgroundColor: '#0d0a18f2', paddingTop: 14, paddingBottom: 14 },
  overlayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  overlayTitle: { color: C.text, fontSize: 20, fontWeight: '700' },
  logRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ffffff22' },
  logName: { fontWeight: '800', fontSize: 14, marginBottom: 2 },
  logText: { color: C.text, fontSize: 15, lineHeight: 21 },
  menu: { gap: 10, minWidth: 260 },
});
