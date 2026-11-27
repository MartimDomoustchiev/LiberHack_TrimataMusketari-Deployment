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
  const body = count > 0 ? s.mapCountBody : s.mapBrowseBody;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}
    onPress={() => router.navigate('/internships')} style={({ pressed }) => ({
      minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10,
      borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card,
      opacity: pressed ? 0.85 : 1,
    })}>
    <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: theme.softOrange,
      alignItems: 'center', justifyContent: 'center' }}>
      <Glyph name="briefcase" size={20} color={theme.brand} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.bold} numberOfLines={1}>{read.data === undefined ? ' ' : title}</Text>
      <Text style={[styles.muted, { fontSize: 12.5 }]} numberOfLines={2}>{read.data === undefined ? ' ' : body}</Text>
    </View>
    <Glyph name="chevron" size={18} color={theme.muted} />
  </Pressable>;
}
