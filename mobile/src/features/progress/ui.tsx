import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Action, Card, styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { strings } from './strings';
import type { Feedback } from './useProgressScreen';

const GLYPHS = {
  pencil: 'M4 20 L5 15.5 L15.5 5 A2.1 2.1 0 0 1 19 8.5 L8.5 19 Z M13.5 7 L17 10.5',
  trash: 'M4 7 H20 M9.5 7 V4.5 H14.5 V7 M6.5 7 L7.5 20 H16.5 L17.5 7 M10 11 V16 M14 11 V16',
  plus: 'M12 5 V19 M5 12 H19',
  link: 'M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10',
  check: 'M5 12.5 L10 17.5 L19 7',
  up: 'M12 19 V5 M6 11 L12 5 L18 11',
  down: 'M12 5 V19 M6 13 L12 19 L18 13',
  award: 'M12 3 A6 6 0 1 0 12 15 A6 6 0 1 0 12 3 M8.5 13.5 L7.5 21 L12 18.5 L16.5 21 L15.5 13.5',
  star: 'M12 3 L14.6 8.6 L20.6 9.2 L16 13.3 L17.4 19.3 L12 16.2 L6.6 19.3 L8 13.3 L3.4 9.2 L9.4 8.6 Z',
  route: 'M6 3 A2.5 2.5 0 1 0 6 8 A2.5 2.5 0 1 0 6 3 M18 16 A2.5 2.5 0 1 0 18 21 A2.5 2.5 0 1 0 18 16 '
    + 'M6 8 V11 C6 13 7.5 14 9.5 14 H14.5 C16.5 14 18 15 18 16',
  sparkle: 'M12 3 L13.8 9.2 L20 11 L13.8 12.8 L12 19 L10.2 12.8 L4 11 L10.2 9.2 Z',
} as const;
export type GlyphName = keyof typeof GLYPHS;

/** Line icons this feature needs that the shared icon set does not have. */
export function Glyph({ name, size = 18, color = theme.brand, weight = 1.9 }: {
  name: GlyphName;
  size?: number;
  color?: string;
  weight?: number;
}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants">
    <Path d={GLYPHS[name]} fill="none" stroke={color} strokeWidth={weight}
      strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

export const layout = StyleSheet.create({
  page: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: 20,
    gap: 16,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  input: {
    ...styles.text,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chip: {
    fontFamily: 'Onest_600SemiBold',
    fontSize: 13,
    color: theme.violet,
    backgroundColor: theme.lavender,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { fontFamily: 'Onest_700Bold', fontSize: 15, color: theme.muted, marginTop: 4 },
});

/** The scrolling page of every screen in this feature: centred column, safe bottom, pull-to-refresh. */
export function Page({ children, refreshing, onRefresh }: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={{ flex: 1, backgroundColor: theme.background }}
    contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
    contentContainerStyle={[layout.page, { paddingLeft: 20 + insets.left, paddingRight: 20 + insets.right,
      paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
    keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
    refreshControl={onRefresh
      ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={theme.brand}
        colors={[theme.brand]} />
      : undefined}>
    {children}
  </ScrollView>;
}

export function Field({ label, note, error, ...props }: TextInputProps & {
  label: string;
  note?: string;
  error?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text style={styles.bold}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} accessibilityHint={note}
      placeholderTextColor={theme.muted}
      onFocus={event => { setFocused(true); props.onFocus?.(event); }}
      onBlur={event => { setFocused(false); props.onBlur?.(event); }}
      style={[layout.input,
        props.multiline && { minHeight: 96, textAlignVertical: 'top' },
        focused && { borderColor: theme.brand },
        error && { borderColor: theme.danger }]} />
    {note ? <Text style={styles.muted}>{note}</Text> : null}
  </View>;
}

export function Chips({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <View style={layout.wrap}>
    {items.map(item => <Text key={item} style={layout.chip}>{item}</Text>)}
  </View>;
}

/** A small labelled button (Edit, Delete, View proof…), 44pt tall. */
export function TextButton({ label, a11y = label, icon, onPress, disabled, danger, link, filled }: {
  label: string;
  a11y?: string;
  icon?: GlyphName;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  link?: boolean;
  filled?: boolean;
}) {
  const color = filled ? '#fff' : danger ? theme.danger : theme.brand;
  const background = filled ? (danger ? theme.danger : theme.brand) : danger ? theme.dangerBg : theme.softOrange;
  return <Pressable accessibilityRole={link ? 'link' : 'button'} accessibilityLabel={a11y}
    accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={4}
    style={({ pressed }) => ({
      minWidth: 44,
      minHeight: 44,
      maxWidth: '100%',
      paddingHorizontal: 14,
      paddingVertical: 4,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: link ? 'transparent' : background,
      paddingLeft: link ? 0 : 14,
      opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
    })}>
    {icon ? <Glyph name={icon} size={16} color={color} /> : null}
    <Text style={[styles.bold, { fontSize: 14, color, flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
  </Pressable>;
}

/** A square 44pt icon-only button; `label` is read by screen readers. */
export function IconButton({ label, icon, onPress, disabled }: {
  label: string;
  icon: GlyphName;
  onPress: () => void;
  disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
    })}>
    <Glyph name={icon} size={18} color={theme.ink} />
  </Pressable>;
}

export function Notice({ text, tone = 'success' }: { text?: string; tone?: 'success' | 'error' | 'warning' }) {
  if (!text) return null;
  const colors = {
    success: { backgroundColor: theme.successBg, color: theme.success },
    error: { backgroundColor: theme.dangerBg, color: theme.danger },
    warning: { backgroundColor: theme.softOrange, color: theme.ink },
  }[tone];
  return <Text accessibilityLiveRegion="polite" accessibilityRole={tone === 'error' ? 'alert' : undefined}
    style={[styles.text, colors, { fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 12, overflow: 'hidden' }]}>
    {text}
  </Text>;
}

/** The server's (or the app's) message for one part of the screen. */
export function Result({ feedback, place }: { feedback: Feedback | null; place: string }) {
  if (feedback?.place !== place) return null;
  return <Notice text={feedback.text} tone={feedback.error ? 'error' : 'success'} />;
}

export function Busy({ text }: { text: string }) {
  return <View accessibilityLiveRegion="polite" style={[styles.row, {
    padding: 12, borderRadius: 12, backgroundColor: theme.lavender,
  }]}>
    <ActivityIndicator color={theme.violet} />
    <Text style={[styles.text, { flex: 1, fontSize: 14, color: theme.ink }]}>{text}</Text>
  </View>;
}

export function Loading() {
  const l = useFeatureStrings(strings);
  return <View style={{ paddingVertical: 48, alignItems: 'center', gap: 12 }}>
    <ActivityIndicator color={theme.brand} />
    <Text style={styles.muted}>{l.loading}</Text>
  </View>;
}

export function LoadFailure({ retry }: { retry: () => void }) {
  const l = useFeatureStrings(strings);
  return <Card>
    <Notice text={l.loadError} tone="error" />
    <Action label={l.retry} secondary onPress={retry} />
  </Card>;
}

/** Delete with an inline "Delete X? Yes, delete / Cancel" step (works the same on phones and the web). */
export function DeleteControl({ title, disabled, onDelete }: {
  title: string;
  disabled: boolean;
  onDelete: () => Promise<boolean>;
}) {
  const l = useFeatureStrings(strings);
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return <TextButton label={l.remove} a11y={l.removeA11y(title)} icon="trash" danger disabled={disabled}
      onPress={() => setConfirming(true)} />;
  }
  return <View style={{ gap: 8, flexBasis: '100%' }}>
    <Text style={[styles.bold, { fontSize: 14 }]}>{l.confirmDelete(title)}</Text>
    <View style={layout.wrap}>
      <TextButton label={l.yesDelete} danger filled disabled={disabled} onPress={async () => {
        await onDelete();
        setConfirming(false);
      }} />
      <TextButton label={l.cancel} disabled={disabled} onPress={() => setConfirming(false)} />
    </View>
  </View>;
}

/** A rounded square with an icon, like the website's IconTile. */
export function Tile({ icon, tone = 'orange', onTint = false }: {
  icon: GlyphName;
  tone?: 'orange' | 'violet' | 'green';
  onTint?: boolean;
}) {
  const colors = {
    orange: [theme.softOrange, theme.brand],
    violet: [theme.lavender, theme.violet],
    green: [theme.successBg, theme.success],
  }[tone];
  // on a tinted card the tile is white, so it stays visible
  return <View style={[layout.tile, { backgroundColor: onTint ? theme.card : colors[0] }]}>
    <Glyph name={icon} size={22} color={colors[1]} />
  </View>;
}
