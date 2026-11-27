import { useState } from 'react';
import { Button, TextInput } from 'react-native';
import { useApp } from '@/lib/app-context';
import { supabase } from '@/lib/supabase';
import { Heading, Label, Screen, WebButton } from '@/lib/ui';
export default function SignIn() {
  const { t } = useApp(); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(false); const [busy, setBusy] = useState(false);
  async function signIn() { setBusy(true); setError(false); try { const result = await supabase.auth.signInWithPassword({ email: email.trim(), password }); setError(!!result.error); } catch { setError(true); } finally { setBusy(false); } }
  return <Screen><Heading>{t('signIn')}</Heading><TextInput accessibilityLabel={t('email')} placeholder={t('email')} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} /><TextInput accessibilityLabel={t('password')} placeholder={t('password')} secureTextEntry value={password} onChangeText={setPassword} />{error && <Label>{t('signInError')}</Label>}<Button title={t('signIn')} disabled={busy} onPress={() => void signIn()} /><WebButton title={t('createAccount')} path="/signup" /><WebButton title={t('forgot')} path="/forgot-password" /></Screen>;
}
