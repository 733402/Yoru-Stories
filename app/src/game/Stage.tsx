// Draws the background and characters. Anything not downloaded yet shows a placeholder,
// so a story is always playable.
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { assetUri, resolveAsset } from '../assets/localAssets';
import { Live2DLayer, usesLive2D } from '../live2d/Live2DLayer';
import { CharacterDef, ShownChar } from '../story/types';
import { C, POS_X } from '../ui/theme';

interface Props {
  bg: string | null;
  panel: string | null;
  chars: Record<string, ShownChar>;
  characters: Record<string, CharacterDef>;
  speakerId?: string;
  width: number;
  height: number;
}

function spriteUri(def: CharacterDef | undefined, expr: string): string | null {
  if (!def?.sprites) return null;
  return assetUri(def.sprites[expr]) ?? assetUri(def.sprites.normal) ?? assetUri(Object.values(def.sprites)[0]);
}

export function Stage({ bg, panel, chars, characters, speakerId, width, height }: Props) {
  const bgUri = resolveAsset('backgrounds', bg);
  const anyLive2D = Object.keys(chars).some((id) => usesLive2D(characters[id]));
  const spriteH = height * 0.92;
  const spriteW = spriteH * 0.62;

  return (
    <View style={StyleSheet.absoluteFill}>
      {bgUri ? (
        <Image source={{ uri: bgUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.bgPlaceholder]}>
          {bg ? <Text style={styles.bgName}>{bg}</Text> : null}
        </View>
      )}

      {anyLive2D && <Live2DLayer chars={chars} characters={characters} />}

      {Object.entries(chars).map(([id, c]) => {
        const def = characters[id];
        if (usesLive2D(def)) return null;
        const uri = spriteUri(def, c.expr);
        const left = width * POS_X[c.pos] - spriteW / 2;
        const dim = speakerId && speakerId !== id ? 0.72 : 1;
        return (
          <View key={id} style={[styles.sprite, { left, width: spriteW, height: spriteH, opacity: dim }]} pointerEvents="none">
            {uri ? (
              <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" contentPosition="bottom" transition={180} />
            ) : (
              <View style={[styles.placeholder, { borderColor: def?.color ?? C.accent }]}>
                <View style={[styles.head, { backgroundColor: (def?.color ?? C.accent) + '66' }]} />
                <View style={[styles.body, { backgroundColor: (def?.color ?? C.accent) + '44' }]} />
                <Text style={styles.phName}>{def?.name ?? id}</Text>
                <Text style={styles.phExpr}>{c.expr}</Text>
              </View>
            )}
          </View>
        );
      })}

      {panel && (
        <View style={[StyleSheet.absoluteFill, styles.panelWrap]} pointerEvents="none">
          {resolveAsset('panels', panel) ? (
            <Image source={{ uri: resolveAsset('panels', panel)! }} style={StyleSheet.absoluteFill} contentFit="contain" transition={200} />
          ) : (
            <Text style={styles.bgName}>{panel} (not downloaded yet)</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panelWrap: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  bgPlaceholder: { backgroundColor: '#1a1530', alignItems: 'center', justifyContent: 'flex-start', paddingTop: 12 },
  bgName: { color: '#ffffff30', fontSize: 13, letterSpacing: 2 },
  sprite: { position: 'absolute', bottom: 0 },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 0, paddingBottom: '45%' },
  head: { width: '42%', aspectRatio: 1, borderRadius: 999, marginBottom: 6 },
  body: { width: '80%', height: '45%', borderTopLeftRadius: 80, borderTopRightRadius: 80, position: 'absolute', bottom: 0 },
  phName: { color: C.text, fontWeight: '700', fontSize: 14, marginTop: 4 },
  phExpr: { color: C.muted, fontSize: 12 },
});
