import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { useFocusedRead } from '@/features/internships/hooks';
import { CATEGORIES, CITIES, KINDS, SCHEDULES, WORKPLACES, type Category } from '@/features/internships/listings';
import { cityName, strings as internships } from '@/features/internships/strings';
import { Chip } from '@/features/internships/ui';
import { Field, LoadFailure, Loading, Notice, Page } from '@/features/progress/ui';
import { loadListing } from './data';
import { BackRow } from './shared';
import {
  draftFromListing, emptyDraft, LIMITS, listingFields, listingProblem, outcomeFromRedirect, type ListingDraft, type Problem,
} from './model';
import { type CompanyStrings, strings } from './strings';

const PROBLEM_TEXT: Record<NonNullable<Problem>, (s: CompanyStrings) => string> = {
  title: s => s.errTitle, category: s => s.errCategory, description: s => s.errDescription, closes: s => s.errCloses,
};

function label(table: object, key: string): string {
  return (table as Record<string, string>)[key] ?? key;
}

function Choices({ title, options, value, text, onChange }: {
  title: string; options: readonly string[]; value: string; text: (v: string) => string; onChange: (v: string) => void;
}) {
  return <View style={{ gap: 8 }}>
    <Text style={styles.bold}>{title}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(o => <Chip key={o} label={text(o)} active={o === value} onPress={() => onChange(o)} />)}
    </View>
  </View>;
}

/** Post or edit a listing of one company (website: src/app/companies/[id]/listings/*, components/listing-form.tsx). */
export default function CompanyListingForm() {
  const params = useLocalSearchParams<{ id: string; listingId?: string }>();
  const companyId = String(params.id ?? '');
  const listingId = params.listingId ? String(params.listingId) : '';
  const editing = listingId !== '';
  const { language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const i = useFeatureStrings(internships);
  const read = useFocusedRead(useCallback(async () => ({
    listing: editing ? await loadListing(listingId) : null,
  }), [editing, listingId]));
  const [draft, setDraft] = useState<ListingDraft>(emptyDraft);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seeded = useRef(false);

  useEffect(() => {
    if (!seeded.current && read.data?.listing) {
      seeded.current = true;
      setDraft(draftFromListing(read.data.listing));
    }
  }, [read.data]);

  const title = <Stack.Screen options={{ title: editing ? s.editListingTitle : s.newListingTitle }} />;
  if (editing && read.data === undefined && !read.error) return <Page>{title}<Loading /></Page>;
  if (editing && read.data === undefined) return <Page>{title}<LoadFailure retry={() => void read.reload()} /></Page>;
  if (editing && read.data && !read.data.listing) return <Page>{title}<Card><Text style={styles.bold}>{s.notFound}</Text></Card></Page>;

  const update = (patch: Partial<ListingDraft>) => setDraft(d => ({ ...d, ...patch }));
  const problem = listingProblem(draft, new Date().toISOString().slice(0, 10));
  const showProblem = (field: NonNullable<Problem>) => tried && problem === field;

  async function save() {
    setTried(true);
    const failed = listingProblem(draft, new Date().toISOString().slice(0, 10));
    if (failed) {
      setError(PROBLEM_TEXT[failed](s));
      return;
    }
    setBusy(true);
    setError('');
    const res = await callAction('saveListing', listingFields(draft, companyId, editing ? listingId : undefined), language);
    setBusy(false);
    const outcome = res.kind === 'redirect' ? outcomeFromRedirect(res.path) : null;
    if (res.kind === 'ok' || outcome?.kind === 'notice') {
      void refresh();
      router.replace({ pathname: '/companies/[id]', params: { id: companyId, notice: outcome?.key ?? 'saved' } });
      return;
    }
    if (res.kind === 'redirect') setError(outcome?.key === 'limit' ? s.errLimit : s.errGeneric);
    else setError(res.kind === 'error' ? res.message : s.errGeneric);
  }

  return <Page>
    <Stack.Screen options={{ title: editing ? s.editListingTitle : s.newListingTitle }} />
    <BackRow label={s.back} to={`/companies/${companyId}`} />
    <Card style={{ gap: 14 }}>
      <Field label={s.fTitle} value={draft.title} maxLength={LIMITS.title} editable={!busy} error={showProblem('title')}
        onChangeText={v => update({ title: v })} />
      <Choices title={s.fCategory} options={CATEGORIES} value={draft.category}
        text={v => label(i.categories, v)} onChange={v => update({ category: v as Category })} />
      <Choices title={s.fKind} options={KINDS} value={draft.kind} text={v => label(i.kinds, v)}
        onChange={v => update({ kind: v as ListingDraft['kind'] })} />
      <Choices title={s.fCity} options={CITIES} value={draft.city} text={v => cityName(language, v)} onChange={v => update({ city: v })} />
      <Choices title={s.fWorkplace} options={WORKPLACES} value={draft.workplace} text={v => label(i.workplace, v)}
        onChange={v => update({ workplace: v as ListingDraft['workplace'] })} />
      <Choices title={s.fSchedule} options={SCHEDULES} value={draft.schedule} text={v => label(i.schedule, v)}
        onChange={v => update({ schedule: v as ListingDraft['schedule'] })} />
      <Field label={s.fTerm} value={draft.term} maxLength={LIMITS.term} editable={!busy} onChangeText={v => update({ term: v })} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label={s.fPaid} active={draft.paid} onPress={() => update({ paid: !draft.paid })} />
        <Chip label={s.fSummer} active={draft.isSummer} onPress={() => update({ isSummer: !draft.isSummer })} />
      </View>
      {draft.paid && <Field label={s.fPayText} value={draft.payText} maxLength={LIMITS.payText} editable={!busy}
        onChangeText={v => update({ payText: v })} />}
      <Field label={s.fCloses} value={draft.closesAt} placeholder="2026-12-31" autoCapitalize="none" editable={!busy}
        error={showProblem('closes')} onChangeText={v => update({ closesAt: v })} />
      <Field label={s.fWho} value={draft.whoCanApply} maxLength={LIMITS.whoCanApply} editable={!busy}
        onChangeText={v => update({ whoCanApply: v })} />
      <Field label={s.fSkills} value={draft.skills} maxLength={LIMITS.skills} editable={!busy} onChangeText={v => update({ skills: v })} />
      <Field label={s.fDescription} value={draft.description} maxLength={LIMITS.description} multiline editable={!busy}
        error={showProblem('description')} onChangeText={v => update({ description: v })} />
      {!!error && <Notice text={error} tone="error" />}
      <Action label={busy ? s.saving : s.save} disabled={busy} onPress={() => void save()} />
    </Card>
  </Page>;
}
