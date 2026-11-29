import { router, Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { sofiaDate } from '@/lib/progress';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { CATEGORIES, KINDS, SCHEDULES, WORKPLACES } from '@/features/internships/listings';
import { useFocusedRead } from '@/features/internships/hooks';
import { strings as internshipStrings } from '@/features/internships/strings';
import { Segmented } from '@/features/internships/ui';
import { Field, LoadFailure, Loading, Notice, Page } from '@/features/progress/ui';
import { loadCompany } from './data';
import { carryNotice } from './carry';
import { draftFromListing, emptyDraft, listingFields, listingProblem, LIMITS, outcomeFromRedirect, type ListingDraft } from './model';
import { strings } from './strings';

/** Post or change a listing (website: src/components/listing-form.tsx and saveListing). */
export function ListingForm({ id }: { id?: string }) {
  const { session, language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const i = useFeatureStrings(internshipStrings);
  const userId = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(() => (id ? loadCompany(userId) : Promise.resolve(null)), [id, userId]));
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const existing = id ? read.data?.listings.find(l => l.id === id) : undefined;
  const current = draft ?? (id ? (existing ? draftFromListing(existing) : null) : emptyDraft());

  if (id && !read.data && !read.error) return <Page><Stack.Screen options={{ title: s.editTitle }} /><Loading /></Page>;
  if (id && read.error && !read.data) return <Page>
    <Stack.Screen options={{ title: s.editTitle }} /><LoadFailure retry={() => void read.reload()} />
  </Page>;
  if (!current) {
    return <Page><Stack.Screen options={{ title: s.editTitle }} />
      <Card><Text style={styles.bold}>{s.notFound}</Text>
        <Action secondary label={s.back} onPress={() => router.replace('/company')} /></Card></Page>;
  }

  const change = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => {
    setError('');
    setDraft({ ...current, [key]: value });
  };

  async function save() {
    if (!current || sending) return;
    const problem = listingProblem(current, sofiaDate(new Date()));
    if (problem) {
      setError({ title: s.errTitle, category: s.errCategory, description: s.errDescription, closes: s.errCloses }[problem]);
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await callAction('saveListing', listingFields(current, id), language);
      if (res.kind === 'unauthorized') return;
      if (res.kind === 'redirect') {
        const outcome = outcomeFromRedirect(res.path);
        if (outcome?.kind === 'notice' && (outcome.key === 'published' || outcome.key === 'saved')) {
          carryNotice(outcome.key);
          void refresh();
          if (router.canGoBack()) router.back();
          else router.replace('/company');
          return;
        }
        setError(outcome?.kind === 'error' && outcome.key === 'limit' ? s.errLimit : s.errGeneric);
        return;
      }
      setError(res.kind === 'error' ? res.message : s.errGeneric);
    } finally {
      setSending(false);
    }
  }

  return <Page>
    <Stack.Screen options={{ title: id ? s.editTitle : s.newTitle }} />
    <Card style={{ gap: 16 }}>
      <Field label={s.fTitle} value={current.title} onChangeText={v => change('title', v)} maxLength={LIMITS.title} editable={!sending} />

      <View style={{ gap: 8 }}>
        <Text style={styles.bold}>{s.fCategory}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map(c => {
            const active = current.category === c;
            return <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: active }}
              accessibilityLabel={i.categories[c]} onPress={() => change('category', c)} style={{
                minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, justifyContent: 'center',
                borderColor: active ? theme.brand : theme.border, backgroundColor: active ? theme.softOrange : theme.card,
              }}>
              <Text style={[styles.bold, { color: active ? theme.brand : theme.ink, fontSize: 14 }]}>{i.categories[c]}</Text>
            </Pressable>;
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.bold}>{s.fKind}</Text>
        <Segmented label={s.fKind} value={current.kind} onChange={v => change('kind', v)}
          options={KINDS.map(k => ({ key: k, label: i.kindOne[k] }))} />
      </View>

      <Field label={s.fCity} value={current.city} onChangeText={v => change('city', v)} maxLength={LIMITS.city} editable={!sending} />

      <View style={{ gap: 8 }}>
        <Text style={styles.bold}>{s.fWorkplace}</Text>
        <Segmented label={s.fWorkplace} value={current.workplace} onChange={v => change('workplace', v)}
          options={WORKPLACES.map(w => ({ key: w, label: i.workplace[w] }))} />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.bold}>{s.fSchedule}</Text>
        <Segmented label={s.fSchedule} value={current.schedule} onChange={v => change('schedule', v)}
          options={SCHEDULES.map(w => ({ key: w, label: i.schedule[w] }))} />
      </View>

      <Field label={s.fTerm} value={current.term} onChangeText={v => change('term', v)} maxLength={LIMITS.term} editable={!sending} />

      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={[styles.bold, { flex: 1 }]}>{s.fPaid}</Text>
        <Switch accessibilityLabel={s.fPaid} value={current.paid} onValueChange={v => change('paid', v)}
          trackColor={{ true: theme.brand }} />
      </View>
      {current.paid && <Field label={s.fPayText} value={current.payText} onChangeText={v => change('payText', v)}
        maxLength={LIMITS.payText} editable={!sending} />}

      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={[styles.bold, { flex: 1 }]}>{s.fSummer}</Text>
        <Switch accessibilityLabel={s.fSummer} value={current.isSummer} onValueChange={v => change('isSummer', v)}
          trackColor={{ true: theme.brand }} />
      </View>

      <Field label={s.fCloses} value={current.closesAt} onChangeText={v => change('closesAt', v)} maxLength={10}
        keyboardType="numbers-and-punctuation" placeholder="2026-12-31" editable={!sending} />
      <Field label={s.fWho} value={current.whoCanApply} onChangeText={v => change('whoCanApply', v)}
        maxLength={LIMITS.whoCanApply} editable={!sending} />
      <Field label={s.fSkills} value={current.skills} onChangeText={v => change('skills', v)}
        maxLength={LIMITS.skills} editable={!sending} />
      <Field label={s.fDescription} value={current.description} onChangeText={v => change('description', v)}
        maxLength={LIMITS.description} multiline editable={!sending} />

      {!!error && <Notice text={error} tone="error" />}
      <Action label={sending ? s.saving : s.save} disabled={sending} onPress={() => void save()} />
      <Action secondary label={s.cancel} disabled={sending} onPress={() => (router.canGoBack() ? router.back() : router.replace('/company'))} />
    </Card>
  </Page>;
}
