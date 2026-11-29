import { openURL } from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { theme } from '@/theme';
import { ExternalFilterChips } from './external-filter-chips';
import { DEFAULT_EXTERNAL_FILTERS, filterExternalJobs, type ExternalJobFilters } from './external-filters';
import { otherSitesStrings } from './strings';
import { Glyph } from './icons';
import { ui } from './ui';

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
 * Posts from other job sites for the person's dream job (website: OtherSitesSection on /internships). Stored posts show
 * at once; with nothing stored, one search runs (it reuses the shared 6-hour cache, so opening the tab again is free)
 * and each site's posts appear as that site answers.
 */
export function OtherSites() {
  const { language } = useApp();
  const s = otherSitesStrings[language];
  const [dream, setDream] = useState<string | null>(null);
  const [cards, setCards] = useState<ExternalJobCard[]>([]);
  const [phase, setPhase] = useState<'loading' | 'searching' | 'done' | 'busy'>('loading');
  const [filters, setFilters] = useState(DEFAULT_EXTERNAL_FILTERS);
  const [filterTime, setFilterTime] = useState(0);
  const request = useRef<AbortController>(null);
  const matching = filterExternalJobs(cards, filters, filterTime);

  function changeFilters(next: ExternalJobFilters) {
    setFilters(next);
    setFilterTime(Date.now());
  }

  const search = useCallback(async (word: string, signal: AbortSignal) => {
    setPhase('searching');
    const started = await callAction('startJobSearch', { keyword: word }, language, 120_000);
    if (signal.aborted) return;
    if (started.kind !== 'ok') { setPhase('busy'); return; }
    const runs = Array.isArray(started.data?.runs) ? (started.data.runs as { id: string }[]) : [];
    const found = new Map<string, ExternalJobCard>();
    const pending = new Set(runs.map(r => r.id));
    for (let round = 0; round < 40 && pending.size > 0 && !signal.aborted; round++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      if (signal.aborted) return;
      await Promise.all([...pending].map(async runId => {
        const reply = await callAction('jobRun', { id: runId }, language);
        const run = reply.kind === 'ok' ? (reply.data?.run as { status?: string } | undefined) : undefined;
        if (reply.kind !== 'ok' || !run || run.status !== 'running') pending.delete(runId);
        if (reply.kind === 'ok') for (const c of cardsOf(reply.data?.jobs)) found.set(c.key, c);
      }));
      if (!signal.aborted) setCards([...found.values()]);
    }
    if (!signal.aborted) setPhase(started.data?.error ? 'busy' : 'done');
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
      setDream(word);
      setCards(stored);
      if (stored.length === 0 && word) await search(word, signal);
      else setPhase('done');
    })();
    return () => controller.abort();
  }, [language, search]);

  return <View style={{ gap: 10 }}>
    <View style={[styles.row, { gap: 8, alignItems: 'center' }]}>
      <Glyph name="search" size={18} color={theme.brand} />
      <Text accessibilityRole="header" style={[styles.bold, { fontSize: 18, flex: 1 }]}>{s.title}</Text>
    </View>
    {!!dream && <Text style={[ui.small, { color: theme.muted }]}>{s.note(dream)}</Text>}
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
    {(phase === 'loading' || phase === 'searching') && <View style={[styles.row, { gap: 8, alignItems: 'center', paddingVertical: 8 }]}>
      <ActivityIndicator color={theme.brand} />
      <Text style={styles.muted}>{s.searching}</Text>
    </View>}
    {phase === 'done' && cards.length === 0 && <Text style={styles.muted}>{dream ? s.none : s.noDream}</Text>}
    {phase === 'busy' && <Text style={styles.muted}>{s.busy}</Text>}
    {(phase === 'done' || phase === 'busy') && !!dream && cards.length === 0 && <Pressable accessibilityRole="button"
      onPress={() => { if (request.current) void search(dream, request.current.signal); }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={[ui.small, { color: theme.brand }]}>{s.retry}</Text>
    </Pressable>}
  </View>;
}
