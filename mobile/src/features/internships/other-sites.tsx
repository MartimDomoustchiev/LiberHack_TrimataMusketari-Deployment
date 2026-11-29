import { openURL } from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { theme } from '@/theme';
import { ExternalFilterChips } from './external-filter-chips';
import { DEFAULT_EXTERNAL_FILTERS, filterExternalJobs, hasExternalFilters, type ExternalJobFilters } from './external-filters';
import { otherSitesStrings } from './strings';
import { Glyph } from './icons';
import { ui } from './ui';
import { cleanQuery } from './web-search';

/** One post from another job site, as the website's /api/jobs routes send it (src/lib/jobs/cards.ts). */
export type ExternalJobCard = {
  key: string; title: string; company: string | null; city: string | null; salaryText: string | null;
  source: string; siteName: string; originalUrl: string | null; percent: number | null;
  postedAt: string | null; remote?: boolean;
};

function cardsOf(value: unknown): ExternalJobCard[] {
  if (!Array.isArray(value)) return [];
  return value.filter((value): value is ExternalJobCard => {
    const card = value as Partial<ExternalJobCard> | null;
    return !!card && typeof card.key === 'string' && typeof card.title === 'string'
      && typeof card.source === 'string' && card.source !== 'listing';
  });
}

/**
 * The stored board feed and keyword search from the website. Each site's results appear as that site answers.
 */
export function OtherSites() {
  const { language } = useApp();
  const s = otherSitesStrings[language];
  const [dream, setDream] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [searchedWord, setSearchedWord] = useState<string | null>(null);
  const [stored, setStored] = useState<ExternalJobCard[]>([]);
  const [results, setResults] = useState<ExternalJobCard[]>([]);
  const [phase, setPhase] = useState<'loading' | 'searching' | 'done' | 'busy' | 'invalid'>('loading');
  const [filters, setFilters] = useState(DEFAULT_EXTERNAL_FILTERS);
  const [filterTime, setFilterTime] = useState(0);
  const request = useRef<AbortController>(null);
  const cards = results.length ? results : stored;
  const matching = !results.length && !hasExternalFilters(filters) ? cards : filterExternalJobs(cards, filters, filterTime);
  const busy = phase === 'loading' || phase === 'searching';
  const word = cleanQuery(keyword);

  function changeFilters(next: ExternalJobFilters) {
    setFilters(next);
    setFilterTime(Date.now());
  }

  const search = useCallback(async (word: string, signal: AbortSignal) => {
    setPhase('searching');
    setSearchedWord(word);
    setResults([]);
    setFilters(DEFAULT_EXTERNAL_FILTERS);
    const started = await callAction('startJobSearch', { keyword: word }, language, 120_000);
    if (signal.aborted) return;
    if (started.kind !== 'ok') {
      setPhase(started.kind === 'error' && started.message === 'invalid' ? 'invalid' : 'busy');
      return;
    }
    const runs = Array.isArray(started.data?.runs) ? (started.data.runs as { id: string }[]) : [];
    const found = new Map<string, ExternalJobCard>();
    const pending = new Set(runs.map(r => r.id));
    const deadline = Date.now() + 240_000;
    while (pending.size > 0 && Date.now() < deadline && !signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      if (signal.aborted) return;
      await Promise.all([...pending].map(async runId => {
        const reply = await callAction('jobRun', { id: runId }, language, 90_000);
        const run = reply.kind === 'ok' ? (reply.data?.run as { status?: string } | undefined) : undefined;
        if (reply.kind !== 'ok' || !run || run.status !== 'running') pending.delete(runId);
        if (reply.kind === 'ok') for (const c of cardsOf(reply.data?.jobs)) found.set(c.key, c);
      }));
      if (!signal.aborted) setResults([...found.values()]);
    }
    if (!signal.aborted) setPhase(pending.size > 0 ? 'busy' : 'done');
  }, [language]);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    void (async () => {
      const reply = await callAction('jobsFeed', {}, language);
      if (signal.aborted) return;
      const word = reply.kind === 'ok' && typeof reply.data?.dream === 'string' ? reply.data.dream : null;
      const stored = reply.kind === 'ok' ? cardsOf(reply.data?.cards) : [];
      setDream(reply.kind === 'ok' && reply.data?.hasDreamMatches === true ? word : null);
      setKeyword(previous => previous || word || '');
      setStored(stored);
      if (stored.length === 0 && word) await search(word, signal);
      else setPhase('done');
    })();
    return () => controller.abort();
  }, [language, search]);

  function submit() {
    if (!busy && word && request.current) void search(word, request.current.signal);
  }

  return <View style={{ gap: 10 }}>
    <Card>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[styles.bold, { fontSize: 18 }]}>{s.searchTitle}</Text>
        <Text style={ui.small}>{s.searchLabel}</Text>
        <View style={[styles.row, { gap: 8, alignItems: 'center' }]}>
          <TextInput accessibilityLabel={s.searchLabel} placeholder={s.searchPlaceholder} placeholderTextColor={theme.muted}
            value={keyword} onChangeText={setKeyword} maxLength={80} returnKeyType="search" autoCorrect={false}
            onSubmitEditing={submit} style={[ui.input, { flex: 1, minWidth: 0 }]} />
          <Action label={s.searchButton} onPress={submit} disabled={busy || !word} />
        </View>
        {phase === 'invalid' && <Text accessibilityRole="alert" style={styles.muted}>{s.errInvalidKeyword}</Text>}
      </View>
    </Card>
    {phase === 'done' && searchedWord && !results.length && <Text accessibilityLiveRegion="polite" style={styles.muted}>{s.noResults}</Text>}
    <View style={[styles.row, { gap: 8, alignItems: 'center' }]}>
      <Glyph name="search" size={18} color={theme.brand} />
      <Text accessibilityRole="header" style={[styles.bold, { fontSize: 18, flex: 1 }]}>{s.title}</Text>
    </View>
    {!!dream && !results.length && !hasExternalFilters(filters) && <Text style={[ui.small, { color: theme.muted }]}>{s.note(dream)}</Text>}
    {cards.length > 0 && <ExternalFilterChips cards={cards} filters={filters} change={changeFilters} />}
    {cards.length > 0 && matching.length === 0 && <View>
      <Text accessibilityLiveRegion="polite" style={styles.muted}>{s.filteredEmpty}</Text>
      <Action label={s.clear} secondary onPress={() => changeFilters(DEFAULT_EXTERNAL_FILTERS)} />
    </View>}
    {matching.map(card => <Pressable key={card.key} accessibilityRole="link"
      accessibilityLabel={s.open(card.title, card.siteName)}
      disabled={!card.originalUrl}
      onPress={() => card.originalUrl && void openURL(card.originalUrl).catch(() => undefined)}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Card>
        <View style={{ gap: 4 }}>
          <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
            <Text style={[styles.bold, { flex: 1, fontSize: 16 }]}>{card.title}</Text>
            {card.percent !== null && <Text style={[ui.small, { color: theme.brand }]}>{card.percent}%</Text>}
          </View>
          {!!(card.company || card.city) && <Text style={styles.muted}>
            {[card.company, card.city].filter(Boolean).join(' · ')}
          </Text>}
          {!!card.salaryText && <Text style={ui.small}>{card.salaryText}</Text>}
          <View style={[styles.row, { gap: 6, alignItems: 'center' }]}>
            <Text style={[ui.small, { color: theme.brand }]}>{card.siteName}</Text>
            <Glyph name="external" size={14} color={theme.brand} />
          </View>
        </View>
      </Card>
    </Pressable>)}
    {busy && <View style={[styles.row, { gap: 8, alignItems: 'center', paddingVertical: 8 }]}>
      <ActivityIndicator color={theme.brand} />
      <Text style={styles.muted}>{s.searching}</Text>
    </View>}
    {phase === 'done' && !searchedWord && cards.length === 0 && <Text style={styles.muted}>{s.none}</Text>}
    {phase === 'busy' && <Text style={styles.muted}>{s.busy}</Text>}
    {phase === 'busy' && !!searchedWord && <Pressable accessibilityRole="button"
      onPress={() => { if (request.current) void search(searchedWord, request.current.signal); }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={[ui.small, { color: theme.brand }]}>{s.retry}</Text>
    </Pressable>}
  </View>;
}
