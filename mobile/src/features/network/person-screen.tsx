import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { Card, ProgressBar, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';
import { loadPerson, type Achievement, type PersonPage } from './data';
import { NetIcon } from './icons';
import {
  avatarUrl, displayName, formatDay, isAnonymous, isFresh, isVerified, listingMeta, REASON_MAX, reportFields,
} from './model';
import { strings, type Labels } from './strings';
import {
  Avatar, Button, CenteredState, ConnectionControls, Feedback, FeedbackLine, Field, Notice, SectionTitle,
  Tag, Tags,
} from './ui';
import { useConnectionActions } from './use-connection-actions';
import { useResource } from './use-resource';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

export default function PersonScreen() {
  const labels = useFeatureStrings(strings);
  const { session, language } = useApp();
  const viewer = session?.user.id ?? '';
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = String(raw ?? '');

  const load = useCallback(() => loadPerson(viewer, id), [viewer, id]);
  const resource = useResource(load);
  const actions = useConnectionActions(resource.reload);
  const page = resource.value;

  const header = <Stack.Screen options={{ title: labels.profileTitle }} />;
  if (page === undefined) {
    return <>{header}{resource.loading
      ? <CenteredState loading text={labels.loading} />
      : <CenteredState text={labels.loadError} actionLabel={labels.retry}
        onAction={() => void resource.reload()} />}
    </>;
  }
  if (page === null) {
    const back = () => router.back();
    return <>{header}<CenteredState text={labels.notFound} actionLabel={labels.back} onAction={back} /></>;
  }

  const { person, path, state } = page;
  const owner = person.id === viewer;
  const employer = person.role === 'employer';
  const name = employer ? person.company_name || person.full_name : displayName(person, viewer, labels.anonymous);
  const steps = path?.path_steps ?? [];
  const done = steps.filter(step => step.done).length;
  const roleTone = person.role === 'youth' ? 'brand' : person.role === 'experienced' ? 'violet' : 'cream';
  const connection = state && state.kind !== 'none' ? state.id : null;

  return <Screen refreshControl={<RefreshControl refreshing={resource.refreshing}
    onRefresh={() => void resource.refresh()} tintColor={theme.brand} />}>
    {header}
    {resource.error ? <Notice tone="error" text={labels.staleError} /> : null}
    <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
      <LinearGradient colors={['#c95800', theme.orange, '#ffb36b']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }}
        style={{ height: 92 }} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 18, gap: 12 }}>
        <View style={{ marginTop: -44, alignSelf: 'flex-start', borderRadius: 48, borderWidth: 4,
          borderColor: theme.card, backgroundColor: theme.card }}>
          <Avatar name={name} uri={avatarUrl(SUPABASE_URL, person, viewer)} size={88} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tag tone={roleTone} label={labels.roles[person.role]} />
          {person.role !== 'youth' && isVerified(person) &&
            <Tag tone="violet" icon="verified" label={labels.verified} />}
          {employer && person.plan === 'premium' && <Tag tone="cream" icon="crown" label={labels.premium} />}
        </View>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ ...styles.heading, fontSize: 25 }}>{name}</Text>
          {!!person.headline &&
            <Text style={{ ...styles.text, fontSize: 16, color: theme.muted }}>{person.headline}</Text>}
          {!!person.city && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <NetIcon name="location" size={14} color={theme.muted} />
            <Text style={{ ...styles.muted, fontFamily: 'Onest_600SemiBold' }}>{person.city}</Text>
          </View>}
        </View>
        {!!person.bio && <Text style={{ ...styles.text, lineHeight: 22 }}>{person.bio}</Text>}
        <Tags items={person.skills} />
        {person.open_to.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
          gap: 6 }}>
          <Text style={{ ...styles.bold, fontSize: 13 }}>{labels.openTo}</Text>
          {person.open_to.map(option => <Tag key={option} tone="violet"
            label={labels.openToOptions[option] ?? option} />)}
        </View>}
        {path && <View style={{ flexDirection: 'row', gap: 12, backgroundColor: theme.cream, borderRadius: 18,
          padding: 14, alignItems: 'center' }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: theme.card,
            alignItems: 'center', justifyContent: 'center' }}>
            <NetIcon name="target" size={22} color={theme.brand} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 11, letterSpacing: 0.8, color: theme.brand }}>
              {labels.careerGoal.toUpperCase()}
            </Text>
            <Text style={styles.title}>{path.dream}</Text>
            {steps.length > 0 && <View style={{ gap: 4, marginTop: 2 }}>
              <ProgressBar value={done / steps.length} />
              <Text style={{ ...styles.muted, fontSize: 12 }}>{labels.stepsDone(done, steps.length)}</Text>
            </View>}
          </View>
        </View>}
        {state && <View style={{ borderRadius: 16, borderWidth: 1, borderColor: theme.border,
          backgroundColor: theme.background, padding: 12 }}>
          <ConnectionControls state={state} name={name} labels={labels} allowRemove
            busy={actions.busy === person.id} feedback={actions.feedback[person.id]}
            onSend={note => actions.send(person.id, note)}
            onRespond={accept => connection && actions.respond(person.id, connection, accept)}
            onRemove={() => connection && actions.remove(person.id, connection)}
            onMessage={() => router.push(`/messages/${person.id}` as Href)} />
        </View>}
        {owner && !person.is_discoverable && !employer && <Notice icon="eye" text={labels.hiddenOwner} />}
        {!owner && <ReportForm personId={person.id} labels={labels} language={language} />}
      </View>
    </Card>

    {employer ? <Roles page={page} labels={labels} />
      : <Achievements items={page.achievements} viewer={viewer} labels={labels} language={language} />}
  </Screen>;
}

function ReportForm({ personId, labels, language }: { personId: string; labels: Labels; language: 'bg' | 'en' }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();

  async function submit() {
    setBusy(true);
    setFeedback(undefined);
    const result = await callAction('submitReport', reportFields(personId, reason), language);
    setBusy(false);
    if (result.kind === 'error') setFeedback({ tone: 'error', text: result.message });
    if (result.kind === 'ok') {
      setReason('');
      setFeedback(result.message ? { tone: 'success', text: result.message } : undefined);
    }
  }

  if (!open) {
    return <View style={{ alignSelf: 'flex-start', gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={labels.report.button}
        onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingRight: 8 }}>
        <NetIcon name="flag" size={15} color={theme.muted} />
        <Text style={{ ...styles.muted, fontFamily: 'Onest_600SemiBold' }}>{labels.report.button}</Text>
      </Pressable>
    </View>;
  }
  return <View style={{ gap: 10, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 12 }}>
    <Text style={styles.bold}>{labels.report.title}</Text>
    <Field value={reason} onChange={setReason} label={labels.report.reason}
      placeholder={labels.report.placeholder} max={REASON_MAX} multiline />
    <FeedbackLine feedback={feedback} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Button label={busy ? labels.report.sending : labels.report.submit} busy={busy}
        onPress={() => void submit()} />
      <Button variant="ghost" label={labels.dismiss} disabled={busy} onPress={() => {
        setOpen(false);
        setFeedback(undefined);
      }} />
    </View>
  </View>;
}

function Achievements({ items, viewer, labels, language }: {
  items: Achievement[]; viewer: string; labels: Labels; language: 'bg' | 'en';
}) {
  const tiles = [theme.softOrange, theme.lavender, theme.cream, theme.successBg];
  const icons = [theme.brand, theme.violet, theme.orange, theme.success];
  return <View style={{ gap: 12 }}>
    <SectionTitle>{labels.achievements}</SectionTitle>
    {items.length === 0 ? <Text style={styles.muted}>{labels.noAchievements}</Text> : items.map((item, index) =>
      <Card key={item.id}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tiles[index % 4],
            alignItems: 'center', justifyContent: 'center' }}>
            <NetIcon name="award" size={22} color={icons[index % 4]} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...styles.title, fontSize: 17 }}>{item.title}</Text>
            <Text style={{ ...styles.muted, fontSize: 12, fontFamily: 'Onest_600SemiBold' }}>
              {formatDay(language, item.achieved_on)}
            </Text>
          </View>
        </View>
        {!!item.description && <Text style={styles.text}>{item.description}</Text>}
        <Tags items={item.skills} />
        {!!item.proof_url && <Pressable accessibilityRole="link" accessibilityLabel={labels.viewProof}
          onPress={() => void Linking.openURL(item.proof_url!).catch(() => undefined)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' }}>
          <NetIcon name="external" size={15} color={theme.brand} />
          <Text style={{ ...styles.bold, color: theme.brand, fontSize: 14 }}>{labels.viewProof}</Text>
        </Pressable>}
        {(item.endorsements ?? []).map(endorsement => {
          const who = endorsement.endorser;
          const whoName = who ? displayName(who, viewer, labels.anonymous) : labels.endorsedByMember;
          const titled = who && who.headline && !isAnonymous(who, viewer);
          const credit = titled ? `${whoName}, ${who.headline}` : whoName;
          return <View key={endorsement.id} style={{ backgroundColor: theme.cream, borderRadius: 16, padding: 12,
            gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <NetIcon name="quote" size={18} color={theme.orange} />
              <Text style={{ ...styles.bold, flex: 1 }}>“{endorsement.comment}”</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar name={whoName} uri={who ? avatarUrl(SUPABASE_URL, who, viewer) : null} size={26} />
              <NetIcon name="verified" size={13} color={theme.violet} />
              <Text style={{ ...styles.muted, flex: 1, fontSize: 12 }}>{credit}</Text>
            </View>
          </View>;
        })}
      </Card>)}
  </View>;
}

function Roles({ page, labels }: { page: PersonPage; labels: Labels }) {
  return <View style={{ gap: 12 }}>
    <SectionTitle>{labels.companyRoles}</SectionTitle>
    {page.roles.length === 0 ? <Text style={styles.muted}>{labels.companyNoRoles}</Text> : page.roles.map(role =>
      <Pressable key={role.id} accessibilityRole="link"
        accessibilityLabel={`${role.title}. ${labels.opensWebsite}`}
        onPress={() => void openWeb(`/internships/${role.id}`)}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: theme.lavender,
            alignItems: 'center', justifyContent: 'center' }}>
            <NetIcon name="briefcase" size={21} color={theme.violet} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...styles.bold, fontSize: 16 }}>{role.title}</Text>
            <Text style={styles.muted}>{listingMeta(role, labels)}</Text>
            {isFresh(role.created_at) && <Text style={{ ...styles.muted, color: theme.brand,
              fontFamily: 'Onest_700Bold' }}>{labels.isNew}</Text>}
          </View>
          <NetIcon name="external" size={16} color={theme.muted} />
        </Card>
      </Pressable>)}
  </View>;
}
