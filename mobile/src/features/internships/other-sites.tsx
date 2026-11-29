import { openURL } from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { theme } from '@/theme';
import { Glyph } from './icons';
import { ui } from './ui';

/** One post from another job site, as the website's /api/jobs routes send it (src/lib/jobs/cards.ts). */
type JobCard = {
  key: string; title: string; company: string | null; city: string | null; salaryText: string | null;
  siteName: string; originalUrl: string | null; percent: number | null;
};

const S = {
  bg: {
    title: 'От други сайтове за работа',
    note: (dream: string) => `Обяви за „${dream}“ от LinkedIn, dev.bg, jobtiger.bg и zaplata.bg. Отварят се на оригиналния сайт.`,
    searching: 'Търсим обяви…',
    none: 'Още няма обяви от други сайтове. Опитай пак по-късно.',
    noDream: 'Избери мечтана работа в „Моят път“ и тук ще се появят обяви за нея.',
    busy: 'Търсачката е заета в момента. Опитай пак след малко.',
    retry: 'Търси пак',
    open: (title: string, site: string) => `${title}, отваря ${site}`,
  },
  en: {
    title: 'From other job sites',
    note: (dream: string) => `Posts for "${dream}" from LinkedIn, dev.bg, jobtiger.bg and zaplata.bg. They open on the original site.`,
    searching: 'Looking for posts…',
    none: 'No posts from other sites yet. Try again later.',
    noDream: 'Pick a dream job in "My path" and posts for it will show up here.',
    busy: 'The search is busy right now. Try again in a moment.',
    retry: 'Search again',
    open: (title: string, site: string) => `${title}, opens ${site}`,
  },
} as const;

function cardsOf(value: unknown): JobCard[] {
  if (!Array.isArray(value)) return [];
  return value.filter((c): c is JobCard => !!c && typeof c === 'object' && typeof (c as JobCard).key === 'string'
    && typeof (c as JobCard).title === 'string');
}

/**
 * Posts from other job sites for the person's dream job (website: OtherSitesSection on /internships). Stored posts show
 * at once; with nothing stored, one search runs (it reuses the shared 6-hour cache, so opening the tab again is free)
 * and each site's posts appear as that site answers.
 */
export function OtherSites() {
  const { language } = useApp();
  const s = S[language];
  const [dream, setDream] = useState<string | null>(null);
  const [cards, setCards] = useState<JobCard[]>([]);
  const [phase, setPhase] = useState<'loading' | 'searching' | 'done' | 'busy'>('loading');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const search = useCallback(async (word: string) => {
    setPhase('searching');
    const started = await callAction('startJobSearch', { keyword: word }, language, 120_000);
    if (!alive.current) return;
    if (started.kind !== 'ok') { setPhase('busy'); return; }
    const runs = Array.isArray(started.data?.runs) ? (started.data.runs as { id: string }[]) : [];
    const found = new Map<string, JobCard>();
    for (const c of cardsOf(started.data?.own)) found.set(c.key, c);
    const pending = new Set(runs.map(r => r.id));
    for (let round = 0; round < 40 && pending.size > 0 && alive.current; round++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      await Promise.all([...pending].map(async runId => {
        const reply = await callAction('jobRun', { id: runId }, language);
        const run = reply.kind === 'ok' ? (reply.data?.run as { status?: string } | undefined) : undefined;
        if (reply.kind !== 'ok' || !run || run.status !== 'running') pending.delete(runId);
        if (reply.kind === 'ok') for (const c of cardsOf(reply.data?.jobs)) found.set(c.key, c);
      }));
      if (alive.current) setCards([...found.values()].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)));
    }
    if (alive.current) setPhase('done');
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const reply = await callAction('jobsFeed', {}, language);
      if (cancelled || !alive.current) return;
      const word = reply.kind === 'ok' && typeof reply.data?.dream === 'string' ? reply.data.dream : null;
      const stored = reply.kind === 'ok' ? cardsOf(reply.data?.cards) : [];
      setDream(word);
      setCards(stored);
      if (stored.length === 0 && word) await search(word);
      else setPhase('done');
    })();
    return () => { cancelled = true; };
  }, [language, search]);

  return <View style={{ gap: 10 }}>
    <View style={[styles.row, { gap: 8, alignItems: 'center' }]}>
      <Glyph name="search" size={18} color={theme.brand} />
      <Text accessibilityRole="header" style={[styles.bold, { fontSize: 18, flex: 1 }]}>{s.title}</Text>
    </View>
    {!!dream && <Text style={[ui.small, { color: theme.muted }]}>{s.note(dream)}</Text>}
    {cards.map(card => <Pressable key={card.key} accessibilityRole="link"
      accessibilityLabel={s.open(card.title, card.siteName)}
      disabled={!card.originalUrl}
      onPress={() => card.originalUrl && void openURL(card.originalUrl).catch(() => undefined)}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Card>
        <View style={{ gap: 4 }}>
          <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
            <Text style={[styles.bold, { flex: 1, fontSize: 16 }]} numberOfLines={2}>{card.title}</Text>
            {card.percent !== null && <Text style={[ui.small, { color: theme.brand }]}>{card.percent}%</Text>}
          </View>
          {!!(card.company || card.city) && <Text style={styles.muted} numberOfLines={1}>
            {[card.company, card.city].filter(Boolean).join(' · ')}
          </Text>}
          {!!card.salaryText && <Text style={ui.small} numberOfLines={1}>{card.salaryText}</Text>}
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
      onPress={() => void search(dream)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={[ui.small, { color: theme.brand }]}>{s.retry}</Text>
    </Pressable>}
  </View>;
}
