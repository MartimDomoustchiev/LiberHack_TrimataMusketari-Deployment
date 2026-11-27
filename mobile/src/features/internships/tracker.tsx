import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadTracker, type ApplicationRow, type SavedRow } from './data';
import { listingMeta } from './format';
import { useActionLock, useFocusedRead } from './hooks';
import { Glyph } from './icons';
import { canWithdraw, isLive, PIPELINE, type ApplicationStatus, type TrackerListing } from './listings';
import { formatDay, strings } from './strings';
import { Empty, Logo, Notice, ReadState, Segmented, Sheet, StatusBadge, ui } from './ui';

type Tab = 'applied' | 'saved';

function Pipeline({ status }: { status: ApplicationStatus }) {
  const s = useFeatureStrings(strings);
  const at = PIPELINE.indexOf(status);
  if (at < 0) return null;
  const color = status === 'offer' ? theme.success : theme.orange;
  return <View accessible accessibilityLabel={`${s.progress}: ${s.status[status]}`}
    style={{ flexDirection: 'row', gap: 6 }}>
    {PIPELINE.map((step, index) => <View key={step} style={{ flex: 1, gap: 4 }}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: index <= at ? color : theme.border }} />
      <Text numberOfLines={1} style={{ fontSize: 11, fontFamily: index <= at ? 'Onest_600SemiBold' : 'Onest_400Regular',
        color: index <= at ? theme.ink : theme.muted }}>{s.status[step]}</Text>
    </View>)}
  </View>;
}

function ListingHead({ listing }: { listing: TrackerListing }) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const closed = !isLive(listing);
  return <Pressable accessibilityRole="button"
    accessibilityLabel={[listing.title, listing.company, closed ? s.listingClosed : ''].filter(Boolean).join(', ')}
    onPress={() => router.push({ pathname: '/internships/[id]', params: { id: listing.id } })}
    style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 48 }}>
    <Logo name={listing.company} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[styles.bold, { fontSize: 16, lineHeight: 21 }]} numberOfLines={2}>{listing.title}</Text>
      <Text style={[styles.text, { fontSize: 14 }]} numberOfLines={1}>{listing.company}</Text>
      <Text style={styles.muted} numberOfLines={2}>
        {listingMeta(listing, s, language)}{closed ? ` · ${s.listingClosed}` : ''}
      </Text>
    </View>
    <View style={{ paddingTop: 2 }}><Glyph name="chevron" size={18} color={theme.muted} /></View>
  </Pressable>;
}

/** My applications: applied and saved (website: src/app/applications/page.tsx). */
export default function Tracker() {
  const { session, language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const params = useLocalSearchParams<{ notice?: string }>();
  const userId = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(() => loadTracker(userId), [userId]));
  const action = useActionLock();
  const [tab, setTab] = useState<Tab>('applied');
  const [withdrawing, setWithdrawing] = useState<ApplicationRow>();
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [sentNotice, setSentNotice] = useState(params.notice === 'sent');
  const [refreshing, setRefreshing] = useState(false);
  const failure = (res: BridgeResponse) => (res.kind === 'error' ? res.message : s.unreachable);

  if (!read.data) return <ReadState error={read.error} retry={() => void read.reload()} />;
  const data = read.data;
  const { applications, saved } = data;

  function withdraw(row: ApplicationRow) {
    setWithdrawing(undefined);
    void action.run(async current => {
      setNotice(undefined);
      setSentNotice(false);
      const res = await callAction('withdrawApplication', { id: row.id }, language);
      // the website finishes with a redirect to /applications?notice=withdrawn
      const ok = res.kind === 'ok' || res.kind === 'redirect';
      if (ok) void refresh();
      if (!current()) return;
      if (!ok) {
        setNotice({ error: true, message: failure(res) });
        return;
      }
      read.setData({
        ...data,
        applications: applications.map(item => (item.id === row.id ? { ...item, status: 'withdrawn' } : item)),
      });
      setNotice({ message: s.withdrawnOk });
      await read.reload();
    });
  }
  function unsave(row: SavedRow) {
    void action.run(async current => {
      setNotice(undefined);
      read.setData({ ...data, saved: saved.filter(item => item.listing.id !== row.listing.id) });
      const res = await callAction('toggleSaved', { listing_id: row.listing.id, save: '0' }, language);
      if (!current()) return;
      if (res.kind !== 'ok') {
        read.setData(data);
        setNotice({ error: true, message: failure(res) });
      }
    });
  }
  async function pull() {
    setRefreshing(true);
    await read.reload();
    setRefreshing(false);
  }
  const appliedIds = new Set(applications.map(row => row.listing.id));

  return <ScrollView contentContainerStyle={[styles.screen, { gap: 12 }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pull()} tintColor={theme.brand}
      colors={[theme.brand]} />}>
    <Stack.Screen options={{ title: s.trackerTitle }} />
    {sentNotice && <Card style={{ alignItems: 'center', backgroundColor: theme.successBg,
      borderColor: theme.successBg, paddingVertical: 24 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: theme.success,
        alignItems: 'center', justifyContent: 'center' }}><Glyph name="check" size={28} color="#fff" /></View>
      <Text accessibilityRole="alert" style={[styles.title, { textAlign: 'center' }]}>{s.sentTitle}</Text>
      <Text style={[styles.text, { textAlign: 'center', color: theme.success }]}>{s.sentNotice}</Text>
      <Action label={s.sentMore} onPress={() => router.navigate('/internships')} />
    </Card>}
    <Segmented<Tab> label={s.trackerTitle} value={tab} onChange={setTab} options={[
      { key: 'applied', label: `${s.tabApplied} (${applications.length})` },
      { key: 'saved', label: `${s.tabSaved} (${saved.length})` },
    ]} />
    {notice && <Notice error={notice.error} message={notice.message} />}

    {tab === 'applied' && (applications.length === 0
      ? <Empty icon="clipboard" title={s.trackerEmpty} body={s.trackerEmptyBody} action={s.browse}
        onPress={() => router.navigate('/internships')} />
      : applications.map(row => <Card key={row.id} style={{ gap: 12 }}>
        <ListingHead listing={row.listing} />
        <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
          <StatusBadge status={row.status} />
          <Text style={styles.muted}>{s.appliedOn(formatDay(language, row.created_at))}</Text>
        </View>
        <Text style={[styles.text, { fontSize: 14, lineHeight: 20 }]}>{s.statusHelp[row.status]}</Text>
        <Pipeline status={row.status} />
        {canWithdraw(row.status) && <Pressable accessibilityRole="button"
          accessibilityLabel={`${s.withdraw}: ${row.listing.title}`} disabled={action.busy}
          onPress={() => setWithdrawing(row)} style={{ minHeight: 44, alignSelf: 'flex-start', marginBottom: -8,
            justifyContent: 'center', opacity: action.busy ? 0.6 : 1 }}>
          <Text style={[ui.small, { color: theme.danger, fontFamily: 'Onest_700Bold' }]}>{s.withdraw}</Text>
        </Pressable>}
      </Card>))}

    {tab === 'saved' && (saved.length === 0
      ? <Empty icon="bookmark" title={s.savedEmpty} body={s.savedEmptyBody} action={s.browse}
        onPress={() => router.navigate('/internships')} />
      : saved.map(row => {
        const listing = row.listing;
        const applied = appliedIds.has(listing.id);
        return <Card key={listing.id} style={{ gap: 12 }}>
          <ListingHead listing={listing} />
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            {applied ? <View style={[styles.row, { gap: 6 }]}>
              <Glyph name="checkCircle" size={18} color={theme.success} />
              <Text style={[ui.small, { color: theme.success }]}>{s.applied}</Text>
            </View> : isLive(listing) ? <Pressable accessibilityRole="button"
              accessibilityLabel={`${s.apply}: ${listing.title}`}
              onPress={() => router.push({ pathname: '/internships/[id]/apply', params: { id: listing.id } })}
              style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: theme.brand,
                justifyContent: 'center' }}>
              <Text style={[ui.small, { color: '#fff', fontFamily: 'Onest_700Bold' }]}>{s.apply}</Text>
            </Pressable> : <Text style={styles.muted}>{s.listingClosed}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={`${s.unsave}: ${listing.title}`}
              disabled={action.busy} onPress={() => unsave(row)} style={{ minHeight: 44, flexDirection: 'row',
                alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
              <Glyph name="bookmark" size={18} color={theme.brand} filled />
              <Text style={[ui.small, { color: theme.brand }]}>{s.unsaveShort}</Text>
            </Pressable>
          </View>
        </Card>;
      }))}

    {withdrawing && <Sheet title={s.withdrawTitle} body={s.withdrawBody} onClose={() => setWithdrawing(undefined)}
      footer={<View style={{ gap: 4 }}>
        <Text style={[styles.bold, { paddingBottom: 6 }]}>{withdrawing.listing.title} · {withdrawing.listing.company}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={s.withdrawConfirm}
          onPress={() => withdraw(withdrawing)} style={{ minHeight: 48, borderRadius: 14,
            backgroundColor: theme.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[styles.bold, { color: '#fff' }]}>{s.withdrawConfirm}</Text>
        </Pressable>
        <Action secondary label={s.cancel} onPress={() => setWithdrawing(undefined)} />
      </View>} />}
  </ScrollView>;
}
