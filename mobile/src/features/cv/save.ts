import { parseResponse, type BridgeResponse } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { cvFields, type CvDraft } from './model';
import { strings } from './strings';

/**
 * Saves the CV through the website's bridge (POST /api/mobile/saveCv → saveCvAction).
 * saveCvAction reads repeated `bullet_id` / `bullet_text` fields with getAll(), which callAction's
 * one-value-per-key `fields` object cannot express, so this sends the same request as callAction
 * (fresh access token, x-lang, 30 s limit, local sign-out on 401) with repeated keys.
 */
export async function saveDraft(draft: CvDraft, language: Language): Promise<BridgeResponse> {
  const unreachable: BridgeResponse = { kind: 'error', message: strings[language].unreachable };
  const base = process.env.EXPO_PUBLIC_WEB_URL;
  if (!base) return unreachable;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const body = new FormData();
    for (const [key, value] of cvFields(draft)) {
      body.append(key, value);
    }
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    let reply: BridgeResponse = { kind: 'unauthorized' };
    if (token) {
      const response = await fetch(`${base.replace(/\/$/, '')}/api/mobile/saveCv`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'x-lang': language },
        body,
        signal: controller.signal,
      });
      reply = await parseResponse(response, language);
    }
    if (reply.kind === 'unauthorized') await supabase.auth.signOut({ scope: 'local' });
    return reply;
  } catch {
    return unreachable;
  } finally {
    clearTimeout(timeout);
  }
}
