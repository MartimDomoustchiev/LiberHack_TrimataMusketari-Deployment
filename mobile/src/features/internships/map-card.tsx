import { router } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadMapCount } from './data';
import { useFocusedRead } from './hooks';
import { Glyph } from './icons';
import { strings } from './strings';

/** Compact card under the Map title: "N new internships for you", opens the board. */
export function InternshipsMapCard() {
  const { session, data } = useApp();
  const s = useFeatureStrings(strings);
  const userId = session?.user.id ?? '';
  const dream = data?.path?.dream ?? '';
  const read = useFocusedRead(useCallback(() => loadMapCount(userId, dream), [userId, dream]));
  const count = read.data ?? 0;
  const title = count > 0 ? s.mapCount(count) : s.mapBrowse;
  return <Pressable accessibilityRole="link" accessibilityLabel={title}
    onPress={() => router.navigate('/internships')} style={({ pressed }) => ({
      minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6,
      borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.cream : theme.card,
    })}>
    <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: theme.softOrange,
      alignItems: 'center', justifyContent: 'center' }}>
      <Glyph name="briefcase" size={17} color={theme.brand} />
    </View>
    <Text style={[styles.bold, { flex: 1, fontSize: 14 }]}>{title}</Text>
    <Glyph name="chevron" size={16} color={theme.muted} />
  </Pressable>;
}
