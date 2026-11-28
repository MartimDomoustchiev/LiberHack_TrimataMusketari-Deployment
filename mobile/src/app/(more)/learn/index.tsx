import { Redirect, Stack } from 'expo-router';
import LearnHome from '@/features/learn/LearnHome';
import { learnMapStrings } from '@/features/map/learn-strings';
import { useApp } from '@/lib/app-context';

export default function LearnListScreen() {
  const { data, language } = useApp();
  if (!data?.learn) return <Redirect href="/map" />;
  return <>
    <Stack.Screen options={{ title: learnMapStrings[language].listTitle }} />
    <LearnHome tab={false} />
  </>;
}
