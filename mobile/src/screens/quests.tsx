import { GoalRing } from '@/lib/goal-ring';
import { useApp } from '@/lib/app-context';
import { TranslationKey } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { Heading, Label, Screen, Status } from '@/lib/ui';
export default function Quests() { const { data, t } = useApp(); if (!data) return null; const p = calculateProgress(data); return <Screen><Status /><Heading>{t('quests')}</Heading><Label>{t('dailyGoal')}: {p.dailyXp}/60 XP</Label><GoalRing xp={p.dailyXp} />{p.quests.map(q => <Label key={q.key}>{t(q.key as TranslationKey)}: {q.current}/{q.target}</Label>)}<Label>{t('activity')}: {p.activity.map(active => active ? '●' : '○').join(' ')}</Label></Screen>; }
