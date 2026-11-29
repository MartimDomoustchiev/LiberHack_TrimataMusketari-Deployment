import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { strings as companyStrings } from '@/features/company/strings';
import { useUnreadCount } from '@/features/messages/unread';
import { theme } from '@/theme';
import { loadMe, type Me } from './data';
import { BoardFilters } from './filters';
import { useBoard } from './hooks';
import { Glyph } from './icons';
import { clearedFilters, hasFilters, initialFilters, KINDS, skillMatch, type Filters, type Kind } from './listings';
import { strings } from './strings';
import { searchQuery } from './web-search';
import { WebSearchRow } from './web-search-row';
import { OtherSites } from './other-sites';
import { Empty, ListingRow, ListingSkeleton, Notice, Segmented, ui } from './ui';

const pill = {
  minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12,
  borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card,
} as const;

// the field's border shows focus instead of the browser's inner outline
const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** The internship board (website: src/app/internships/page.tsx). */
export default function Board() {
  const { session, t, data, language } = useApp();
  const s = useFeatureStrings(strings);
  const co = useFeatureStrings(companyStrings);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [me, setMe] = useState<Me>();
  const board = useBoard(filters);
  const userId = session?.user.id;
  const unread = useUnreadCount();

  // skills for the match pills; refreshed on return (logging an achievement can add skills)
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    loadMe(userId).then(setMe).catch(() => {});
  }, [userId]));

  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim();
      setFilters(previous => (previous.q === q ? previous : { ...previous, q }));
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  function patch(value: Partial<Filters>) {
    setFilters(previous => ({ ...previous, ...value }));
  }
  function clear() {
    setSearch('');
    setFilters(previous => clearedFilters(previous));
  }
  const filtered = hasFilters(filters) || search.trim() !== '';
  // links to other job sites: what is typed, else the user's dream job
  const webQuery = searchQuery(search, data?.path?.dream, filters.kind, language);
  const loading = board.phase === 'loading';

  const header = <View style={{ gap: 14, paddingBottom: 4 }}>
    <Text style={[ui.small, { color: theme.muted }]}>{s.boardEyebrow}</Text>
    <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
      {/* messages are only about jobs: the conversations with the companies of listings and with the people who wrote to you */}
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? s.messagesUnread(unread) : s.messages}
        onPress={() => router.push('/messages')} style={pill}>
        <Glyph name="chat" size={18} color={theme.brand} />
        <Text style={[ui.small, { color: theme.brand }]}>{s.messages}</Text>
        {unread > 0 && <View style={{ minWidth: 20, minHeight: 20, borderRadius: 10, paddingHorizontal: 6,
          alignItems: 'center', justifyContent: 'center', backgroundColor: theme.brand }}>
          <Text style={[ui.small, { color: '#fff', fontSize: 12 }]}>{unread}</Text>
        </View>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.myApplications}
        onPress={() => router.push('/internships/applications')} style={pill}>
        <Glyph name="clipboard" size={18} color={theme.brand} />
        <Text style={[ui.small, { color: theme.brand }]}>{s.myApplications}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={co.title}
        onPress={() => router.push('/companies')} style={pill}>
        <Glyph name="briefcase" size={18} color={theme.brand} />
        <Text style={[ui.small, { color: theme.brand }]}>{co.title}</Text>
      </Pressable>
    </View>
    <View style={{ gap: 4, marginTop: -6 }}>
      <Text accessibilityRole="header" style={styles.heading}>{s.kinds[filters.kind]}</Text>
      <Text style={styles.muted}>
        {loading ? ' ' : s.boardCounts(board.counts.total, board.counts.fresh)}
      </Text>
    </View>
    <Segmented<Kind> label={s.type} value={filters.kind} onChange={kind => patch({ kind })}
      options={KINDS.map(kind => ({ key: kind, label: s.kinds[kind] }))} />
    <View style={[ui.input, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0,
      borderColor: searchFocused ? theme.brand : theme.border }]}>
      <Glyph name="search" size={19} color={theme.muted} />
      <TextInput accessibilityLabel={s.searchLabel} placeholder={s.searchPh} placeholderTextColor={theme.muted}
        value={search} onChangeText={setSearch} maxLength={80} returnKeyType="search" autoCorrect={false}
        onSubmitEditing={() => patch({ q: search.trim() })}
        onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)}
        style={[{ flex: 1, minHeight: 46, fontFamily: 'Onest_400Regular', fontSize: 16, color: theme.ink },
          noWebOutline]} />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel={s.clearSearch}
        onPress={() => setSearch('')} style={{ width: 44, height: 44, marginRight: -10,
          alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name="close" size={17} color={theme.muted} />
      </Pressable>}
    </View>
    <BoardFilters filters={filters} patch={patch} />
    {filtered && <Pressable accessibilityRole="button" accessibilityLabel={s.clear} onPress={clear}
      style={{ minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Glyph name="close" size={15} color={theme.muted} />
      <Text style={[ui.small, { color: theme.muted }]}>{s.clear}</Text>
    </Pressable>}
    {/* posts from other job sites for the dream job, then our own listings below */}
    <OtherSites />
    <WebSearchRow query={webQuery} />
  </View>;

  let footer: React.ReactElement | undefined;
  if (board.phase === 'error') {
    footer = <Card>
      <Notice error message={s.unreachable} />
      <Action label={t('retry')} onPress={board.retry} />
    </Card>;
  } else if (board.phase === 'more') {
    footer = <ActivityIndicator accessibilityLabel={s.loadingMore} color={theme.brand} style={{ padding: 16 }} />;
  } else if (board.phase === 'ready' && board.rows.length > 0 && !board.more) {
    footer = <Text style={[styles.muted, { textAlign: 'center', paddingVertical: 12 }]}>{s.endOfList}</Text>;
  }

  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
    <FlatList
      data={loading ? [] : board.rows}
      keyExtractor={row => row.id}
      contentContainerStyle={[styles.screen, { gap: 12, paddingBottom: 24 }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={board.phase === 'refreshing'} onRefresh={board.refresh}
        tintColor={theme.brand} colors={[theme.brand]} />}
      onEndReached={board.next}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={header}
      renderItem={({ item }) => <ListingRow listing={item}
        match={me && item.skills.length ? skillMatch(item.skills, me.skills).pct : null}
        onPress={() => router.push({ pathname: '/internships/[id]', params: { id: item.id } })} />}
      ListEmptyComponent={loading ? <ListingSkeleton />
        : board.phase === 'ready' ? <Empty title={s.emptyTitle} body={s.emptyBody}
          action={filtered ? s.clear : t('retry')} onPress={filtered ? clear : board.refresh} />
          : undefined}
      ListFooterComponent={footer}
    />
  </SafeAreaView>;
}
