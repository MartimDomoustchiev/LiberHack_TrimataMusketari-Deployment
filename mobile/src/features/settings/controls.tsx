import { openURL } from 'expo-linking';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { maxLength, type Draft, type FieldKey } from './profile';
import { strings, type SettingsStrings } from './strings';

export const local = StyleSheet.create({
  field: {
    minHeight: 48, paddingVertical: 11, paddingHorizontal: 12, backgroundColor: theme.background,
    borderColor: theme.border, borderWidth: 1, borderRadius: 12,
  },
  chip: {
    minHeight: 44, minWidth: 44, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6,
    backgroundColor: theme.card, borderRadius: 22, borderWidth: 1, borderColor: theme.border,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6,
  },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 2 },
  notice: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
});

/** An inline message under a form: green for success, red for errors, read out by screen readers. */
export function Feedback({ message, error = false }: { message?: string; error?: boolean }) {
  if (!message) return null;
  return (
    <View style={[local.notice, { backgroundColor: error ? theme.dangerBg : theme.successBg }]}>
      <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
        style={[styles.bold, { fontSize: 14, color: error ? theme.danger : theme.success }]}>
        {message}
      </Text>
    </View>
  );
}

export function Heading({ children, sub }: { children: string; sub?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
    </View>
  );
}

/** A label above a value, like the closed rows on the website's settings page. */
export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={[styles.muted, { fontFamily: 'Onest_600SemiBold' }]}>{label}</Text>
      <Text style={styles.text}>{value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={local.divider} />;
}

export function Choice({ label, selected, onPress, disabled, lang }: {
  label: string; selected: boolean; onPress: () => void; disabled?: boolean; lang?: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityLanguage={lang}
      disabled={disabled} accessibilityState={{ selected, disabled }} onPress={onPress}
      style={[local.chip, selected && { borderColor: theme.brand, backgroundColor: theme.softOrange },
        disabled && { opacity: 0.6 }]}>
      <Text style={[styles.bold, { fontSize: 14 }, selected && { color: theme.brand }]}>{label}</Text>
    </Pressable>
  );
}

function OutArrow({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10" fill="none" stroke={color} strokeWidth={1.8}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Opens a page of the website for what the bridge does not offer (email, password, deletion). */
export function WebsiteLink({ label, path, danger }: { label: string; path: string; danger?: boolean }) {
  const s = useFeatureStrings(strings);
  const [failed, setFailed] = useState(false);
  const color = danger ? theme.danger : theme.brand;
  async function open() {
    const base = process.env.EXPO_PUBLIC_WEB_URL;
    setFailed(false);
    if (!base) {
      setFailed(true);
      return;
    }
    try {
      await openURL(base.replace(/\/$/, '') + path);
    } catch {
      setFailed(true);
    }
  }
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={label} accessibilityHint={s.opensWebsite}
        onPress={open} style={local.link}>
        <Text style={[styles.bold, { flex: 1, color }]}>{label}</Text>
        <OutArrow color={color} />
      </Pressable>
      {failed && <Feedback error message={s.linkError} />}
    </View>
  );
}

const placeholders: Partial<Record<FieldKey, keyof SettingsStrings>> = {
  headline: 'headlinePh', city: 'cityPh', skills: 'skillsPh', dream: 'dreamPlaceholder',
};
const autoComplete: Partial<Record<FieldKey, 'given-name' | 'additional-name' | 'family-name'>> = {
  first_name: 'given-name', middle_name: 'additional-name', last_name: 'family-name',
};

export function Field({ field, value, change, disabled, children }: {
  field: FieldKey; value: string; change: (value: string) => void; disabled: boolean; children?: ReactNode;
}) {
  const s = useFeatureStrings(strings);
  const placeholder = placeholders[field];
  const multiline = field === 'bio';
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.bold}>{s[field]}</Text>
      <TextInput accessibilityLabel={s[field]} editable={!disabled} value={value} onChangeText={change}
        maxLength={maxLength[field]} multiline={multiline} autoComplete={autoComplete[field]}
        placeholder={placeholder ? String(s[placeholder]) : undefined} placeholderTextColor={theme.muted}
        autoCapitalize={field.endsWith('_name') || field === 'city' ? 'words' : 'sentences'}
        style={[styles.text, local.field, multiline && { minHeight: 104, textAlignVertical: 'top' },
          disabled && { opacity: 0.6 }]} />
      {children}
      {field === 'skills' && <Text style={styles.muted}>{s.skillsAuto}</Text>}
    </View>
  );
}

export function Fields({ keys, draft, change, disabled }: {
  keys: readonly FieldKey[]; draft: Draft; change: (field: FieldKey, value: string) => void; disabled: boolean;
}) {
  return keys.map(key => (
    <Field key={key} field={key} value={draft[key]} disabled={disabled} change={value => change(key, value)} />
  ));
}
