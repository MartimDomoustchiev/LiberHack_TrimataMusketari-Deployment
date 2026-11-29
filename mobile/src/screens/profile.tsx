import { HubMenu } from '@/features/hub/HubMenu';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { HeroPanel } from '@/components/HeroPanel';
import { Ionicons } from '@/components/icons';
import { Medallion } from '@/components/Medallion';
import { Action, Card, IconName, Mascot, Screen, StatusPill, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { careerTheme, careerThemes } from '@/lib/career';
import { TranslationKey } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';

function BadgeMedallion({ title, unlocked, progress, icon, columns, state }: {
  title: string; unlocked: boolean; progress: string; icon: IconName; columns: number; state: string;
}) {
  return <View accessible accessibilityLabel={`${title}, ${state}, ${progress}`}
    style={[profile.badge, { width: `${100 / columns}%` }]}>
    <View>
      <Medallion icon={icon} metal={unlocked ? 'gold' : 'stone'} size={62} />
      {!unlocked && <View style={profile.lock}><Ionicons name="lock-closed" color={theme.card} size={11} /></View>}
    </View>
    <Text style={profile.label}>{title}</Text>
    {!unlocked && <Text style={styles.muted}>{progress}</Text>}
  </View>;
}
export default function Profile() {
  const { data, t, language, setLanguage } = useApp();
  const { width, fontScale } = useWindowDimensions();
  if (!data) return null;
  const selectedTheme = careerTheme(data.path?.dream ?? '');
  const career = careerThemes[selectedTheme];
  const p = calculateProgress(data);
  const icons: IconName[] = ['footsteps', 'flag', 'trophy', 'ribbon', 'star', 'people', 'briefcase', 'flame',
    'school', 'star'];
  const bg = language === 'bg';
  const columns = Math.max(1, Math.min(4, Math.floor((width - 40) / (96 * fontScale))));
  const done = data.steps.filter(step => step.done).length;
  return <Screen tab><StatusPill /><Text accessibilityRole="header" style={styles.heading}>
    {bg ? 'Награди и профил' : 'Rewards & profile'}</Text>
    <HeroPanel tone="violet" art={<Mascot theme={selectedTheme} standing size={86} />}>
      <Text style={styles.muted}>{t('mascot')}</Text>
      <Text style={styles.title}>{data.path?.dream || career[language]}</Text>
      {!!data.steps.length && <Text style={[styles.muted, { marginTop: 4 }]}>
        {done}/{data.steps.length} {bg ? 'завършени етапа' : 'stages completed'}</Text>}
    </HeroPanel>
    <View style={profile.section}>
      <Text accessibilityRole="header" style={[styles.title, { flexShrink: 1 }]}>{t('badges')}</Text>
      <Text style={styles.muted}>{p.badges.filter(b => b.unlocked).length}/{p.badges.length}</Text>
    </View>
    <Card style={profile.collection}>
      {p.badges.map((badge, index) => <BadgeMedallion key={badge.key} title={t(badge.key as TranslationKey)}
        unlocked={badge.unlocked} progress={`${Math.min(badge.current, badge.target)}/${badge.target}`}
        columns={columns} state={badge.unlocked ? t('done') : bg ? 'Заключено' : 'Locked'} icon={icons[index]} />)}
    </Card>
    <HubMenu />
    <Card><Text style={styles.title}>{language === 'bg' ? 'Език и изход' : 'Language & sign out'}</Text>
      <Text style={styles.muted}>{t('language')}</Text>
      <View style={{ ...styles.row, backgroundColor: theme.background, borderRadius: 14, padding: 4 }}>
        {(['bg', 'en'] as const).map(value => <Pressable key={value} accessibilityRole="button"
          accessibilityLabel={value === 'bg' ? 'Български' : 'English'}
          accessibilityState={{ selected: language === value }} onPress={() => void setLanguage(value)}
          style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10,
            backgroundColor: language === value ? theme.card : 'transparent' }}>
          <Text style={styles.bold}>{value === 'bg' ? 'БГ' : 'EN'}</Text></Pressable>)}
      </View>
      <Action secondary label={t('website')} onPress={() => void openWeb('')} />
      <Action secondary label={t('signOut')} onPress={() => void supabase.auth.signOut()} />
    </Card>
  </Screen>;
}

const profile = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  collection: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, padding: 4 },
  badge: { alignItems: 'center', paddingHorizontal: 4, paddingVertical: 12, gap: 4 },
  lock: { position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, borderRadius: 9,
    borderWidth: 1, borderColor: theme.card, backgroundColor: theme.muted, alignItems: 'center', justifyContent: 'center' },
  label: { ...styles.bold, fontSize: 13, textAlign: 'center' },
});
