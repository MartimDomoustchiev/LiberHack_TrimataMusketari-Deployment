import { useState } from 'react';
import { Button, View } from 'react-native';
import { useApp } from '@/lib/app-context';
import { setStepDone } from '@/lib/data';
import { Heading, Label, Screen, Status, WebButton } from '@/lib/ui';
export default function MapScreen() { const { data, t, refresh } = useApp(); const [busy, setBusy] = useState(false); const [error, setError] = useState(false); if (!data) return null;
  async function toggle(id: string, done: boolean) { setBusy(true); setError(false); try { await setStepDone(id, done); await refresh(); } catch { setError(true); } finally { setBusy(false); } }
  return <Screen><Status /><Heading>{t('map')}</Heading>{!data.path ? <><Label>{t('noPath')}</Label><WebButton title={t('createPath')} path="/path" /></> : <><Label>{data.path.dream}</Label>{data.steps.map(step => <View key={step.id}><Label>{step.position}. {step.title} {step.done ? '✓' : ''}{'\n'}{step.description}</Label><Button title={t(step.done ? 'undo' : 'markDone')} disabled={busy} onPress={() => void toggle(step.id, !step.done)} /></View>)}</>}{error && <Label>{t('error')}</Label>}</Screen>;
}
