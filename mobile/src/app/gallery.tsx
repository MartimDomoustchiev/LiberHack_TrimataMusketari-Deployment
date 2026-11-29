import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';
import { Action, MapBackdrop, Mascot, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { careerThemes, Theme } from '@/lib/career';

export default function Gallery() {
  const { t } = useApp();
  if (process.env.EXPO_PUBLIC_GALLERY !== '1') return <Redirect href="/" />;
  return <Screen standalone>
    <Action secondary label={t('back')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
    {(Object.keys(careerThemes) as Theme[]).map(theme => <View key={theme} style={{ gap: 12 }}>
      <Text style={styles.heading}>{theme} · {careerThemes[theme].en}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
        <View style={{ gap: 12 }}>
          <Mascot theme={theme} size={120} /><Mascot theme={theme} size={64} />
        </View>
        <View style={{ width: 360, height: 1400, maxWidth: '100%', overflow: 'hidden', borderRadius: 16 }}>
          <MapBackdrop theme={theme} width={360} height={1400} />
        </View>
      </View>
    </View>)}
  </Screen>;
}
