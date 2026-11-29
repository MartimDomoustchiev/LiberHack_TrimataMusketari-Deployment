import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { styles } from '@/components';
import { theme } from '@/theme';

/** A back row at the top of a company screen (the website's "All companies" / company name links). */
export function BackRow({ label, to }: { label: string; to: string }) {
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => router.navigate(to as never)}
    style={{ minHeight: 44, justifyContent: 'center' }}>
    <Text style={[styles.bold, { color: theme.muted }]}>← {label}</Text>
  </Pressable>;
}

export function Pill({ text, tone = 'muted' }: { text: string; tone?: 'muted' | 'ok' }) {
  return <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3,
    backgroundColor: tone === 'ok' ? theme.successBg : theme.lavender }}>
    <Text style={[styles.bold, { fontSize: 12, color: tone === 'ok' ? theme.success : theme.violet }]}>{text}</Text>
  </View>;
}
