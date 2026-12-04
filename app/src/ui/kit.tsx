// Small shared UI pieces so every screen looks the same.
import React from 'react';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';

export function Btn({
  label,
  onPress,
  kind = 'normal',
  disabled,
  style,
  small,
}: {
  label: string;
  onPress: () => void;
  kind?: 'normal' | 'primary' | 'danger' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        kind === 'primary' && { backgroundColor: C.accent, borderColor: C.accent },
        kind === 'danger' && { borderColor: C.danger },
        kind === 'ghost' && { backgroundColor: 'transparent', borderColor: 'transparent' },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.35 },
        style,
      ]}
    >
      <Text style={[styles.btnText, small && { fontSize: 13 }, kind === 'danger' && { color: C.danger }]}>{label}</Text>
    </Pressable>
  );
}

export function Screen({
  title,
  onBack,
  children,
  right,
}: {
  title: string;
  onBack?: () => void;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  const inset = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingLeft: inset.left + 16, paddingRight: inset.right + 16, paddingTop: inset.top + 8 }]}>
      <View style={styles.header}>
        {onBack ? <Btn label="‹ Back" onPress={onBack} kind="ghost" small /> : <View />}
        <Text style={styles.title}>{title}</Text>
        <View style={{ minWidth: 70, alignItems: 'flex-end' }}>{right}</View>
      </View>
      <View style={{ flex: 1, paddingBottom: inset.bottom + 8 }}>{children}</View>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Label({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[{ color: C.muted, fontSize: 13 }, style]}>{children}</Text>;
}

export function Stepper({
  label,
  value,
  display,
  onChange,
  step,
  min,
  max,
}: {
  label: string;
  value: number;
  display: string;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000));
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepLabel}>{label}</Text>
      <Btn label="−" small onPress={() => onChange(clamp(value - step))} disabled={value <= min} />
      <Text style={styles.stepValue}>{display}</Text>
      <Btn label="+" small onPress={() => onChange(clamp(value + step))} disabled={value >= max} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { color: C.text, fontSize: 20, fontWeight: '700' },
  btn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.panelBorder,
    alignItems: 'center',
  },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 12 },
  btnText: { color: C.text, fontSize: 15, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  stepLabel: { color: C.text, fontSize: 15, flex: 1 },
  stepValue: { color: C.text, fontSize: 15, minWidth: 70, textAlign: 'center' },
});
