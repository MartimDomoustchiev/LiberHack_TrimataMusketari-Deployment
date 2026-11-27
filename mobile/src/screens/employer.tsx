import { Text } from 'react-native';
import { Action, Card, Mark, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { supabase } from '@/lib/supabase';
import { openWeb } from '@/lib/ui';

export default function Employer() {
  const { t, language } = useApp();
  return <Screen><Mark size={48} /><Text style={styles.heading}>OneForAll</Text><Card>
    <Text style={styles.text}>{language === 'bg'
      ? 'Приложението е за млади хора, които изграждат своя път. Менторите и работодателите използват сайта.'
      : 'The app is for young people building their path. Mentors and employers use the website.'}</Text>
    <Action label={t('website')} onPress={() => void openWeb('')} />
    <Action secondary label={t('signOut')} onPress={() => void supabase.auth.signOut()} />
  </Card></Screen>;
}
