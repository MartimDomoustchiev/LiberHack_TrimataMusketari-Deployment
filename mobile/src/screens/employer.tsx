import { Button } from 'react-native';
import { useApp } from '@/lib/app-context';
import { supabase } from '@/lib/supabase';
import { Label, Screen, WebButton } from '@/lib/ui';
export default function Employer() { const { t, data } = useApp(); return <Screen><Label>{t(data?.profile.role === 'employer' ? 'employer' : 'unsupported')}</Label><WebButton title={t('website')} path="" /><Button title={t('signOut')} onPress={() => void supabase.auth.signOut()} /></Screen>; }
