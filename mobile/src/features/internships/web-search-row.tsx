import { openURL } from 'expo-linking';
import { Pressable, Text, View } from 'react-native';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { Glyph } from './icons';
import { ui } from './ui';
import { JOB_SITES, jobSearchUrl, SITE_NAMES } from './web-search';
import { strings } from './web-search-strings';

/** "Also search other sites": opens LinkedIn, jobs.bg or zaplata.bg in the browser with `query` filled in. */
export function WebSearchRow({ query }: { query: string }) {
  const s = useFeatureStrings(strings);
  return <View style={{ gap: 8 }}>
    <Text numberOfLines={2} style={[ui.small, { color: theme.muted }]}>{query ? s.titleFor(query) : s.title}</Text>
    <View style={ui.wrap}>
      {JOB_SITES.map(site => <Pressable key={site} accessibilityRole="link"
        accessibilityLabel={s.open(SITE_NAMES[site], query)}
        onPress={() => void openURL(jobSearchUrl(site, query)).catch(() => undefined)}
        style={({ pressed }) => ({
          minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14,
          borderRadius: 14, borderWidth: 1, borderColor: theme.border,
          backgroundColor: pressed ? theme.softOrange : theme.card,
        })}>
        <Text style={[ui.small, { color: theme.ink }]}>{SITE_NAMES[site]}</Text>
        <Glyph name="external" size={15} color={theme.brand} />
      </Pressable>)}
    </View>
  </View>;
}
