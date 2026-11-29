import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Action, Card, styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';
import { initials } from './model';
import { strings } from './strings';

/** Line icons drawn like the app's own icon set (24 × 24, 1.8 stroke, round caps). */
const iconPaths = {
  chat: 'M20 11a8 8 0 0 1-8 8H8l-5 3 1.4-6A8 8 0 1 1 20 11Z',
  send: 'M4 12 L20 4 L14 20 L11 13 Z M11 13 L20 4',
  flag: 'M5 21 V3 M5 4 H18 L15 8 L18 12 H5',
  open: 'M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10',
} as const;

export function Icon({ name, size = 22, color = theme.brand }: {
  name: keyof typeof iconPaths | 'more'; size?: number; color?: string;
}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    {name === 'more'
      ? [5, 12, 19].map(x => <Circle key={x} cx={x} cy={12} r={1.9} fill={color} />)
      : <Path d={iconPaths[name]} fill="none" stroke={color} strokeWidth={1.8}
          strokeLinecap="round" strokeLinejoin="round" />}
  </Svg>;
}

export function Avatar({ name, photo, size = 48 }: { name: string; photo?: string | null; size?: number }) {
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const uri = photo ? supabase.storage.from('avatars').getPublicUrl(photo).data.publicUrl : undefined;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[local.avatar, shape]}>
    {uri && uri !== failedPhoto
      ? <Image accessible={false} source={{ uri }} style={StyleSheet.absoluteFill}
          onError={() => setFailedPhoto(uri)} />
      : <Text style={[styles.bold, { color: theme.brand, fontSize: Math.round(size * 0.36) }]}>
          {initials(name)}
        </Text>}
  </View>;
}

export function EmptyInbox() {
  const s = useFeatureStrings(strings);
  return <Card style={local.empty}>
    <View style={local.emptyIcon}>
      <Icon name="chat" size={30} />
    </View>
    <Text style={styles.title}>{s.empty}</Text>
    <Text style={[styles.text, { textAlign: 'center' }]}>{s.emptyHint}</Text>
  </Card>;
}

export function ReadStatus({ failed, retry }: { failed: boolean; retry: () => void }) {
  const s = useFeatureStrings(strings);
  return <View style={local.status}>
    {failed ? <>
      <Text accessibilityRole="alert" style={[styles.text, { textAlign: 'center' }]}>{s.loadError}</Text>
      <Action label={s.retry} secondary onPress={retry} />
    </> : <ActivityIndicator accessibilityLabel={s.loading} color={theme.brand} />}
  </View>;
}

/** A bottom sheet in the style of the map's step sheet: dimmed backdrop that closes it, rounded panel. */
export function Sheet({ visible, onClose, children }: {
  visible: boolean; onClose: () => void; children: ReactNode;
}) {
  const s = useFeatureStrings(strings);
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={local.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={onClose}
        style={{ flex: 1 }} />
      <View style={[local.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 16,
        marginLeft: insets.left, marginRight: insets.right }]}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets contentContainerStyle={{ gap: 14 }}>
          {children}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

/** A full-width row in a sheet: icon, label, 52 pt tall. */
export function SheetRow({ icon, label, onPress, color = theme.ink }: {
  icon: keyof typeof iconPaths; label: string; onPress: () => void; color?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [local.sheetRow, pressed && { backgroundColor: theme.cream }]}>
    <Icon name={icon} color={color} />
    <Text style={[styles.bold, { color, flex: 1 }]}>{label}</Text>
  </Pressable>;
}

export const fieldStyle = StyleSheet.create({
  input: {
    ...styles.text, minHeight: 46, paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: theme.background, borderRadius: 14, borderWidth: 1, borderColor: theme.border,
  },
  error: { ...styles.text, color: theme.danger },
});

const local = StyleSheet.create({
  avatar: {
    overflow: 'hidden', backgroundColor: theme.softOrange, alignItems: 'center', justifyContent: 'center',
  },
  empty: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 36 },
  emptyIcon: {
    width: 60, height: 60, borderRadius: 20, backgroundColor: theme.softOrange,
    justifyContent: 'center', alignItems: 'center', marginBottom: 6,
  },
  status: { flex: 1, padding: 24, gap: 12, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  sheet: {
    maxHeight: '88%', backgroundColor: theme.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 24, paddingTop: 24,
  },
  sheetRow: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12,
    borderRadius: 14,
  },
});
