import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Action, Card, Mark, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { supabase } from '@/lib/supabase';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';

export default function SignIn() {
  const { t, language, setLanguage } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function signIn() {
    setBusy(true);
    setError(false);
    try {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setError(!!result.error);
    } catch { setError(true); } finally { setBusy(false); }
  }
  const inputStyle = { borderWidth: 1, borderColor: theme.border, borderRadius: 14, minHeight: 50,
    paddingHorizontal: 14, color: theme.ink, fontFamily: 'Onest_400Regular' };
  return <Screen><View style={{ paddingTop: 50, gap: 14 }}>
    <Mark size={48} /><Text style={styles.heading}>OneForAll</Text>
    <Text style={styles.text}>{language === 'bg' ? 'От първия стаж до мечтаната работа' :
      'From your first internship to your dream job'}</Text>
  </View><Card>
    <Text style={styles.title}>{t('signIn')}</Text>
    <Text style={styles.bold}>{t('email')}</Text>
    <TextInput accessibilityLabel={t('email')} style={inputStyle} autoCapitalize="none"
      keyboardType="email-address" value={email} onChangeText={setEmail} />
    <Text style={styles.bold}>{t('password')}</Text>
    <TextInput accessibilityLabel={t('password')} style={inputStyle} secureTextEntry
      value={password} onChangeText={setPassword} />
    {error && <Text accessibilityRole="alert" style={{ ...styles.text, color: theme.danger }}>{t('signInError')}</Text>}
    <Action label={busy ? t('loading') : t('signIn')} disabled={busy} onPress={() => void signIn()} />
    <Action secondary label={t('forgot')} onPress={() => void openWeb('/forgot-password')} />
  </Card>
    <Action secondary label={t('createAccount')} onPress={() => void openWeb('/signup')} />
    <Action secondary label={language === 'bg' ? 'English' : 'Български'}
      onPress={() => void setLanguage(language === 'bg' ? 'en' : 'bg')} />
  </Screen>;
}
