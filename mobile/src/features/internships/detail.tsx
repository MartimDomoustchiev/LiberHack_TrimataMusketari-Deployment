import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';
import { loadDetail, loadMe, type Detail as DetailData, type Me } from './data';
import { placeLabel } from './format';
import { useActionLock, useFocusedRead } from './hooks';
import { Glyph, type GlyphName } from './icons';
import { daysAgo, formatPay, isLive, skillMatch, skillsAlreadyOnPath, websiteHost } from './listings';
import { formatDay, postedLabel, strings } from './strings';
import { Logo, MatchPill, Notice, Pill, ReadState, StatusBadge, TextLink, tones, ui } from './ui';

type Loaded = { detail: DetailData | null; me: Me };

function Fact({ icon, text }: { icon: GlyphName; text: string }) {
  return <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
    <View style={{ paddingTop: 1 }}><Glyph name={icon} size={18} color={theme.ink} /></View>
    <Text style={[styles.text, { flex: 1, color: theme.ink }]}>{text}</Text>
  </View>;
}

function Glance({ label, value }: { label: string; value: string }) {
  return <View style={{ gap: 3 }}>
    <Text style={ui.label}>{label}</Text>
    <Text style={[styles.text, { lineHeight: 21 }]}>{value}</Text>
  </View>;
}

/** One listing (website: src/app/internships/[id]/page.tsx). */
export default function ListingDetail() {
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 320;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, data: app, language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const userId = session?.user.id ?? '';
  const load = useCallback(async (): Promise<Loaded> => {
    const [detail, me] = await Promise.all([loadDetail(String(id), userId), loadMe(userId)]);
    return { detail, me };
  }, [id, userId]);
  const read = useFocusedRead(load);
  const action = useActionLock();
  const [saveError, setSaveError] = useState<string>();
  const [skillsResult, setSkillsResult] = useState<{ added: number } | { error: string }>();
  const [adding, setAdding] = useState(false);

  if (!read.data) return <ReadState error={read.error} retry={() => void read.reload()} />;
  const { detail, me } = read.data;
  const title = <Stack.Screen options={{ title: detail ? s.kindOne[detail.listing.kind] : s.listingTitle }} />;
  if (!detail) {
    return <View style={styles.screen}>{title}
      <Card><Text style={styles.bold}>{s.notFound}</Text>
        <Action secondary label={s.backToBoard} onPress={() => router.navigate('/internships')} /></Card>
    </View>;
  }
  const loaded = read.data;
  const l = detail.listing;
  const live = isLive(l);
  const match = skillMatch(l.skills, me.skills);
  const steps = app?.steps.map(step => step.title) ?? [];
  const onPath = skillsAlreadyOnPath(match.missing, steps, s.learnStep);
  const pay = formatPay(l, language, { paid: s.paid, unpaid: s.unpaid });
  const place = placeLabel(l, s, language);
  const failure = (res: BridgeResponse) => (res.kind === 'error' ? res.message : s.unreachable);

  function toggleSaved() {
    const next = !detail!.saved;
    void action.run(async current => {
      setSaveError(undefined);
      read.setData({ ...loaded, detail: { ...detail!, saved: next } });
      const res = await callAction('toggleSaved', { listing_id: l.id, save: next ? '1' : '0' }, language);
      if (!current()) return;
      if (res.kind !== 'ok') {
        read.setData({ ...loaded, detail: { ...detail!, saved: !next } });
        setSaveError(failure(res));
      }
    });
  }
  function addSkills() {
    void action.run(async current => {
      setSkillsResult(undefined);
      setAdding(true);
      const res = await callAction('addSkillsToPath', { listing_id: l.id }, language);
      setAdding(false);
      if (res.kind === 'ok') void refresh();
      if (!current()) return;
      setSkillsResult(res.kind === 'ok' ? { added: res.added ?? 0 } : { error: failure(res) });
    });
  }

  const skillsNote = skillsResult && 'added' in skillsResult
    ? (skillsResult.added > 0 ? s.matchAdded(skillsResult.added) : s.matchAlready)
    : onPath ? s.matchAlready : null;

  let bar = null;
  if (detail.application) {
    const active = detail.application.status !== 'withdrawn' && detail.application.status !== 'rejected';
    const tone = active ? tones.success : tones.quiet;
    bar = <Pressable accessibilityRole="button"
      accessibilityLabel={`${s.applied}: ${s.status[detail.application.status]}. ${s.appliedHint}`}
      onPress={() => router.push('/internships/applications')} style={{
        minHeight: 52, borderRadius: 14, backgroundColor: tone.bg, paddingHorizontal: 14, paddingVertical: 8,
        flexDirection: 'row', alignItems: 'center', gap: 10,
      }}>
      <Glyph name="checkCircle" size={20} color={tone.fg} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bold, { color: tone.fg }]}>{s.applied}</Text>
        <Text style={[styles.muted, { color: tone.fg }]}>{s.appliedHint}</Text>
      </View>
      <View style={{ alignSelf: 'center' }}><StatusBadge status={detail.application.status} /></View>
    </Pressable>;
  } else if (l.employer_id === userId) {
    bar = <Pressable accessibilityRole="button" accessibilityLabel={s.myCompany} onPress={() => router.push(l.company_id ? { pathname: '/companies/[id]', params: { id: l.company_id } } : '/companies')} style={{
      minHeight: 52, borderRadius: 14, backgroundColor: theme.brand, alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 14,
    }}>
      <Text style={[styles.bold, { color: '#fff' }]}>{s.myCompany}</Text>
    </Pressable>;
  } else if (!live) {
    bar = <View style={{ minHeight: 52, borderRadius: 14, backgroundColor: theme.cream, justifyContent: 'center',
      paddingHorizontal: 14 }}>
      <Text style={[styles.bold, { color: theme.muted, textAlign: 'center' }]}>{s.closedNotice}</Text>
    </View>;
  } else {
    bar = <View style={[styles.row, { gap: 12 }, compact && { flexDirection: 'column', alignItems: 'stretch' }]}>
      {!compact && <Logo name={l.company} size={40} />}
      {!compact && <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.bold, { fontSize: 14 }]}>{l.company}</Text>
        <Text numberOfLines={1} style={styles.muted}>{l.title}</Text>
      </View>}
      <Pressable accessibilityRole="button" accessibilityLabel={s.apply}
        onPress={() => router.push({ pathname: '/internships/[id]/apply', params: { id: l.id } })} style={{
          minHeight: 48, paddingHorizontal: 22, borderRadius: 14, backgroundColor: theme.brand,
          alignItems: 'center', justifyContent: 'center',
        }}>
        <Text style={[styles.bold, { color: '#fff' }]}>{s.apply}</Text>
      </Pressable>
    </View>;
  }

  return <View style={{ flex: 1, backgroundColor: theme.background }}>
    {title}
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.screen, { paddingBottom: 28 }]}>
      <Card style={{ gap: 14 }}>
        <View style={[styles.row, { alignItems: 'flex-start', gap: 14 }]}>
          <Logo name={l.company} size={60} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.bold}>{l.company}</Text>
            <View style={[styles.row, { gap: 5 }]}>
              <Glyph name="verified" size={16} color={tones.lagoon.fg} />
              <Text style={[ui.small, { color: tones.lagoon.fg }]}>{s.verifiedEmployer}</Text>
            </View>
          </View>
        </View>
        <Text accessibilityRole="header" style={[styles.heading, { fontSize: 25, lineHeight: 31 }]}>{l.title}</Text>
        <View style={{ gap: 8 }}>
          <Fact icon="cash" text={pay} />
          <Fact icon="pin" text={place} />
          <Fact icon="briefcase" text={`${s.schedule[l.schedule]} · ${s.kindOne[l.kind]}`} />
        </View>
        <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.brand }} />
          <Text style={[ui.small, { color: theme.brand }]}>{postedLabel(s, daysAgo(l.created_at))}</Text>
          {!!l.closes_at && <Text style={styles.muted}>· {s.closesOn(formatDay(language, l.closes_at))}</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={detail.saved ? s.saved : s.save}
          accessibilityHint={s.saveHint} accessibilityState={{ selected: detail.saved }}
          disabled={action.busy} onPress={toggleSaved} style={{
            minHeight: 46, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 8,
            alignItems: 'center', justifyContent: 'center',
            borderColor: detail.saved ? theme.brand : theme.border,
            backgroundColor: detail.saved ? theme.softOrange : theme.card,
          }}>
          <Glyph name="bookmark" size={18} color={theme.brand} filled={detail.saved} />
          <Text style={[styles.bold, { color: theme.brand }]}>{detail.saved ? s.saved : s.save}</Text>
        </Pressable>
        {saveError && <Notice error message={saveError} />}
      </Card>

      <Card style={{ gap: 14 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.atAGlance}</Text>
        {!!l.who_can_apply && <Glance label={s.whoCanApply} value={l.who_can_apply} />}
        {!!l.term && <Glance label={s.term} value={`${l.term}${l.is_summer ? ` · ${s.summer}` : ''}`} />}
        <Glance label={s.field} value={s.categories[l.category]} />
        <Glance label={s.workplaceLabel} value={place} />
        <Glance label={s.pay} value={formatPay(l, language, { paid: s.payNotListed, unpaid: s.unpaid })} />
        {l.skills.length > 0 && <View style={{ gap: 6 }}>
          <Text style={ui.label}>{s.skills}</Text>
          <View style={ui.wrap}>
            {l.skills.map(skill => {
              const has = match.have.some(item => item.toLowerCase() === skill.trim().toLowerCase());
              return <View key={skill} accessible accessibilityLabel={has ? `${skill}, ${s.youHaveThis}` : skill}>
                <Pill label={skill} tone={has ? 'success' : 'night'}
                  icon={has ? <Glyph name="check" size={13} color={theme.success} /> : undefined} />
              </View>;
            })}
          </View>
        </View>}
      </Card>

      <Card>
        <Text accessibilityRole="header" style={styles.title}>{s.aboutRole}</Text>
        <Text style={[styles.text, { lineHeight: 22 }]}>{l.description}</Text>
      </Card>

      <Card style={{ borderColor: theme.border, borderWidth: 1.5, gap: 12 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.matchTitle}</Text>
        {l.skills.length === 0 ? <Text style={styles.text}>{s.matchNoSkills}</Text> : <>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            <MatchPill pct={match.pct} />
            <Text style={styles.text}>{s.matchScore(match.have.length, match.have.length + match.missing.length)}</Text>
          </View>
          {match.have.length > 0 && <View style={{ gap: 6 }}>
            <Text style={ui.label}>{s.matchHave}</Text>
            <View style={ui.wrap}>{match.have.map(skill => <Pill key={skill} label={skill} tone="success"
              icon={<Glyph name="check" size={13} color={theme.success} />} />)}</View>
          </View>}
          {match.missing.length > 0 && <View style={{ gap: 6 }}>
            <Text style={ui.label}>{s.matchMissing}</Text>
            <View style={ui.wrap}>{match.missing.map(skill => <Pill key={skill} label={skill} tone="quiet" />)}</View>
          </View>}
          {match.missing.length > 0 && (!app?.path ? <View style={{ gap: 2 }}>
            <Text style={styles.muted}>{s.matchNoPath}</Text>
            <TextLink label={s.createPath} onPress={() => void openWeb('/path')} />
          </View> : skillsNote ? <Notice message={skillsNote}>
            <TextLink label={s.matchSeePath} onPress={() => router.navigate('/')} />
          </Notice> : <>
            {skillsResult && 'error' in skillsResult && <Notice error message={skillsResult.error} />}
            <Action label={adding ? s.matchAdding : s.matchAddToPath} disabled={action.busy}
              onPress={addSkills} />
          </>)}
        </>}
      </Card>

      <Card style={{ gap: 6 }}>
        <Text style={ui.label}>{s.companyProfile}</Text>
        <Text style={styles.title}>{l.company}</Text>
        <Text style={styles.bold}>{s.openRoles(detail.openRoles)}</Text>
        {!!detail.about && <View style={{ gap: 2, marginTop: 6 }}>
          <Text style={ui.label}>{s.aboutCompany}</Text>
          <Text style={[styles.text, { lineHeight: 21 }]}>{detail.about}</Text>
        </View>}
        {/^https?:\/\//i.test(detail.website) && <Pressable accessibilityRole="link" accessibilityLabel={detail.website}
          onPress={() => void Linking.openURL(detail.website)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={[styles.bold, { color: theme.brand }]}>{websiteHost(detail.website)}</Text>
        </Pressable>}
      </Card>
    </ScrollView>
    <View style={{ backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.border,
      paddingHorizontal: 16, paddingVertical: 10 }}>
      {bar}
    </View>
  </View>;
}
