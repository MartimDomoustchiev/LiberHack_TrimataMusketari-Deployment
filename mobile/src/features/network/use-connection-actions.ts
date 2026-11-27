import { useCallback, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { callAction, type MobileAction } from '@/lib/bridge';
import { removeFields, requestFields, responseFields } from './model';
import { notifyNotificationsChanged } from './notifications';
import type { Feedback } from './ui';

/**
 * The website's network actions through the bridge. respondToRequest and removeConnection return nothing
 * (RLS decides silently), so after every write the screen reloads and shows what the database says.
 * Feedback is kept per person, so it shows on the card that was used.
 */
export function useConnectionActions(reload: () => Promise<void>) {
  const { language } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, Feedback | undefined>>({});

  const run = useCallback(async (person: string, action: MobileAction, fields: Record<string, string>) => {
    setBusy(person);
    setFeedback(previous => ({ ...previous, [person]: undefined }));
    const result = await callAction(action, fields, language);
    if (result.kind === 'error') {
      setFeedback(previous => ({ ...previous, [person]: { tone: 'error', text: result.message } }));
    }
    if (result.kind !== 'unauthorized') {
      await reload();
      notifyNotificationsChanged();
    }
    setBusy(null);
    return result.kind === 'ok' || result.kind === 'redirect';
  }, [language, reload]);

  return {
    busy,
    feedback,
    send: (person: string, note: string) => run(person, 'sendConnectionRequest', requestFields(person, note)),
    respond: (person: string, id: string, accept: boolean) =>
      void run(person, 'respondToRequest', responseFields(id, accept)),
    remove: (person: string, id: string) => void run(person, 'removeConnection', removeFields(id)),
  };
}
