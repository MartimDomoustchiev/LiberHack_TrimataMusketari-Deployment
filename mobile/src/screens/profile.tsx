import { Button } from 'react-native';
import { useApp } from '@/lib/app-context';
import { careerTheme, careerThemes } from '@/lib/career';
import { TranslationKey } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { Heading, Label, Screen, Status } from '@/lib/ui';
export default function Profile() { const { data, t, language, setLanguage } = useApp(); if (!data) return null; const theme = careerThemes[careerTheme(data.path?.dream ?? '')]; const p = calculateProgress(data); return <Screen><Status /><Heading>{t('profile')}</Heading><Label>{data.profile.first_name}</Label><Label>{t('mascot')}: {theme[language]}</Label><Heading>{t('badges')}</Heading>{p.badges.map(b => <Label key={b.key}>{b.unlocked ? '✓' : '○'} {t(b.key as TranslationKey)}: {Math.min(b.current, b.target)}/{b.target}</Label>)}<Label>{t('language')}</Label><Button title={language === 'bg' ? 'English' : 'Български'} onPress={() => void setLanguage(language === 'bg' ? 'en' : 'bg')} /><Button title={t('signOut')} onPress={() => void supabase.auth.signOut()} /></Screen>; }
