import { Ionicons } from '@/components/icons';
import { HubMenu } from '@/features/hub/HubMenu';
import { Pressable, Text, View } from 'react-native';
import { Action, Card, IconName, Mascot, Screen, StatusPill, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { careerTheme, careerThemes } from '@/lib/career';
import { TranslationKey } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';

function BadgeMedallion({ title, unlocked, progress, icon }: {
  title: string; unlocked: boolean; progress: string; icon: IconName;
}) {
  return <View style={{ width: '25%', alignItems: 'center', padding: 4, gap: 4 }}>
    <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
      backgroundColor: unlocked ? theme.softOrange : theme.border }}>
      <Ionicons name={unlocked ? icon : 'lock-closed'} size={24} color={unlocked ? theme.brand : theme.muted} />
    </View><Text style={{ ...styles.muted, fontSize: 11, lineHeight: 14, textAlign: 'center' }} numberOfLines={2}>{title}</Text>
    {!unlocked && <Text style={styles.muted}>{progress}</Text>}
  </View>;
}
export default function Profile() {
  const { data, t, language, setLanguage } = useApp();
  if (!data) return null;
  const selectedTheme = careerTheme(data.path?.dream ?? '');
  const career = careerThemes[selectedTheme];
  const p = calculateProgress(data);
  const icons: IconName[] = ['footsteps', 'flag', 'trophy', 'ribbon', 'star', 'people', 'briefcase', 'flame',
    'school', 'star'];
  return <Screen><StatusPill /><Text style={styles.heading}>
    {language === 'bg' ? 'Награди и профил' : 'Rewards & profile'}</Text>
    <Card style={{ backgroundColor: theme.lavender, alignItems: 'center', padding: 24 }}>
      <Mascot theme={selectedTheme} size={120} />
      <Text style={styles.title}>{t('mascot')}: {career[language]}</Text>
      <Text style={{ ...styles.muted, textAlign: 'center' }}>{language === 'bg'
        ? 'Облеклото следва мечтаната ти професия' : 'Their outfit follows your dream job'}</Text>
    </Card>
    <Text style={styles.title}>{t('badges')}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {p.badges.map((badge, index) => <BadgeMedallion key={badge.key} title={t(badge.key as TranslationKey)}
        unlocked={badge.unlocked} progress={`${Math.min(badge.current, badge.target)}/${badge.target}`}
        icon={icons[index]} />)}
    </View>
    <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
      <Text style={styles.bold}>{p.xp} XP</Text><Text style={styles.bold}>{t('level')} {p.level}</Text>
      <Text style={styles.bold}>{data.steps.filter(step => step.done).length}/{data.steps.length}</Text>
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
