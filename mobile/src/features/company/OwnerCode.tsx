import { useCallback } from 'react';
import { Text } from 'react-native';
import { Card, styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { useFocusedRead } from '@/features/internships/hooks';
import { loadOwnerCode } from './data';
import { strings } from './strings';

/** The person's own owner code, shown in Settings → Account (website: the owner-code card in src/app/settings/page.tsx). */
export function OwnerCodeCard() {
  const s = useFeatureStrings(strings);
  const read = useFocusedRead(useCallback(() => loadOwnerCode(), []));
  return <Card style={{ gap: 8 }}>
    <Text style={styles.title}>{s.ownerCodeTitle}</Text>
    <Text style={styles.muted}>{s.ownerCodeSub}</Text>
    <Text selectable accessibilityLabel={s.ownerCodeTitle} style={[styles.heading, { letterSpacing: 3 }]}>{read.data ?? '—'}</Text>
  </Card>;
}
