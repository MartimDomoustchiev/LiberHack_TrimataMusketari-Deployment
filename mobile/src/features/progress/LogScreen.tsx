import * as Linking from 'expo-linking';
import { Stack, useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import type { Language } from '@/lib/i18n';
import { theme } from '@/theme';
import { loadLog } from './data';
import { byMonth, dayLabel, endorsementByline, monthLabel, type Achievement } from './model';
import { strings } from './strings';
import {
  Chips, DeleteControl, Glyph, layout, LoadFailure, Loading, Notice, Page, Result, TextButton, Tile,
} from './ui';
import { useProgressScreen, type Feedback } from './useProgressScreen';

function Endorsements({ item, viewerId }: { item: Achievement; viewerId: string }) {
  const l = useFeatureStrings(strings);
  const list = item.endorsements ?? [];
  if (!list.length) return null;
  return <View style={{ gap: 8 }}>
    <View style={[styles.row, { gap: 6 }]}>
      <Glyph name="star" size={16} color={theme.orange} />
      <Text style={[styles.bold, { fontSize: 14, flexShrink: 1 }]}>{l.endorsements(list.length)}</Text>
    </View>
    {list.map(endorsement => <View key={endorsement.id} style={{
      backgroundColor: theme.cream, borderRadius: 14, padding: 12, gap: 6,
      borderLeftWidth: 3, borderLeftColor: theme.orange,
    }}>
      <Text style={[styles.bold, { fontSize: 14, lineHeight: 20 }]}>{l.quote(endorsement.comment)}</Text>
      <Text style={styles.muted}>
        {endorsementByline(endorsement.endorser, viewerId, {
          anonymous: l.anonymous,
          member: l.endorsedByMember,
        })}
      </Text>
    </View>)}
  </View>;
}

function AchievementCard({ item, stepTitle, viewerId, language, busy, feedback, onEdit, onDelete, onOpenProof }: {
  item: Achievement;
  stepTitle?: string;
  viewerId: string;
  language: Language;
  busy: boolean;
  feedback: Feedback | null;
  onEdit: () => void;
  onDelete: () => Promise<boolean>;
  onOpenProof: () => void;
}) {
  const l = useFeatureStrings(strings);
  const meta = [dayLabel(item.achieved_on, language), stepTitle ? l.stepLabel(stepTitle) : '']
    .filter(Boolean)
    .join(' · ');
  return <Card>
    <View style={[styles.row, { alignItems: 'flex-start', gap: 12 }]}>
      <Tile icon="award" tone={item.step_id ? 'green' : 'orange'} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { fontSize: 17, lineHeight: 23 }]}>{item.title}</Text>
        <Text style={styles.muted}>{meta}</Text>
      </View>
    </View>
    {item.description ? <Text style={[styles.text, { lineHeight: 21 }]}>{item.description}</Text> : null}
    <Chips items={item.skills} />
    {item.proof_url
      ? <View style={{ alignSelf: 'flex-start' }}>
        <TextButton link icon="link" label={l.viewProof} onPress={onOpenProof} />
      </View>
      : null}
    <Endorsements item={item} viewerId={viewerId} />
    <Result feedback={feedback} place={`a:${item.id}`} />
    <View style={[layout.wrap, { borderTopWidth: 1, borderColor: theme.border, paddingTop: 10 }]}>
      <TextButton label={l.edit} a11y={l.editA11y(item.title)} icon="pencil" disabled={busy} onPress={onEdit} />
      <DeleteControl title={item.title} disabled={busy} onDelete={onDelete} />
    </View>
  </Card>;
}

export default function LogScreen() {
  const l = useFeatureStrings(strings);
  const router = useRouter();
  const screen = useProgressScreen(loadLog);
  const { data, language } = screen;
  const stepTitles = new Map((data?.steps ?? []).map(step => [step.id, step.title]));
  const months = byMonth(data?.achievements ?? []);

  async function openProof(item: Achievement) {
    try {
      await Linking.openURL(item.proof_url ?? '');
    } catch {
      screen.setFeedback({ place: `a:${item.id}`, error: true, text: l.openError });
    }
  }

  return <>
    <Stack.Screen options={{ title: l.log, headerBackButtonDisplayMode: 'minimal' }} />
    <Page refreshing={screen.pulling} onRefresh={() => void screen.pull()}>
      <Card style={{ backgroundColor: theme.lavender, borderColor: theme.lavender }}>
        <View style={[styles.row, { gap: 12 }]}>
          <Tile icon="award" tone="violet" onTint />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{data ? l.count(data.achievements.length) : l.log}</Text>
            <Text style={[styles.muted, { lineHeight: 18 }]}>{l.logSub}</Text>
          </View>
        </View>
        <Action label={l.addAchievement} disabled={screen.busy} onPress={() => router.push('/log/new')} />
      </Card>
      <Result feedback={screen.feedback} place="top" />
      {screen.loadError && data ? <Notice text={l.loadError} tone="error" /> : null}
      {!data && screen.loadError ? <LoadFailure retry={() => void screen.reload()} /> : null}
      {!data && !screen.loadError ? <Loading /> : null}
      {data && !data.achievements.length
        ? <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Tile icon="sparkle" />
          <Text style={styles.title}>{l.emptyTitle}</Text>
          <Text style={[styles.muted, { textAlign: 'center', fontSize: 14, lineHeight: 20 }]}>{l.emptyBody}</Text>
        </Card>
        : null}
      {months.map(([month, items]) => <View key={month} style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={layout.section}>{monthLabel(month, language)}</Text>
        {items.map(item => <AchievementCard key={item.id} item={item} viewerId={screen.userId}
          stepTitle={item.step_id ? stepTitles.get(item.step_id) : undefined}
          language={language} busy={screen.busy} feedback={screen.feedback}
          onEdit={() => router.push({ pathname: '/log/[id]', params: { id: item.id } })}
          onDelete={() => screen.submit('top', 'deleteAchievement', { id: item.id }, l.deleted)}
          onOpenProof={() => void openProof(item)} />)}
      </View>)}
    </Page>
  </>;
}
