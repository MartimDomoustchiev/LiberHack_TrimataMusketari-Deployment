import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse, type MobileAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { strings } from './strings';

export function useProfileAction() {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const locked = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit(
    name: MobileAction,
    fields: Record<string, string>,
    onResult: (reply: Extract<BridgeResponse, { kind: 'ok' | 'redirect' }>) => Promise<void>,
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const reply = await callAction(name, fields, language);
      if (!mounted.current || reply.kind === 'unauthorized') return;
      if (reply.kind === 'error') setError(reply.message);
      else await onResult(reply);
    } catch {
      if (mounted.current) setError(s.saveError);
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return { busy, error, setError, submit };
}
