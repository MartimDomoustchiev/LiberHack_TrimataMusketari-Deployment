import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Inbox from '@/features/messages/Inbox';
import { strings as messages } from '@/features/messages/strings';
import NetworkScreen from '@/features/network/network-screen';
import { strings as network } from '@/features/network/strings';
import { Segments } from '@/features/network/ui';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

type Section = 'network' | 'messages';

export default function PeopleScreen() {
  const { language } = useApp();
  const { section, tab } = useLocalSearchParams<{ section?: string | string[]; tab?: string | string[] }>();
  const networkTab = typeof tab === 'string' ? tab : undefined;
  const current = section === 'messages' ? 'messages' : 'network';
  return <SafeAreaView edges={['top', 'left', 'right']} style={local.screen}>
    <View style={local.header}>
      <Segments<Section> value={current} onChange={value => router.setParams({ section: value })} options={[
        { value: 'network', label: network[language].networkTitle },
        { value: 'messages', label: messages[language].title },
      ]} />
    </View>
    {current === 'messages' ? <Inbox /> : <NetworkScreen key={networkTab} initialTab={networkTab} />}
  </SafeAreaView>;
}

const local = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
});
