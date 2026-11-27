import { Redirect } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { MapBackdrop, Mascot, styles } from '@/components';
import { careerThemes, Theme } from '@/lib/career';
import { theme as colors } from '@/theme';

export default function Gallery() {
  if (process.env.EXPO_PUBLIC_GALLERY !== '1') return <Redirect href="/" />;
  return <ScrollView contentContainerStyle={{ padding: 20, gap: 24, backgroundColor: colors.background }}>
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
  </ScrollView>;
}
