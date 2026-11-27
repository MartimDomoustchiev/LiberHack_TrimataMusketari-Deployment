import { Tabs } from 'expo-router';
import { useApp } from '@/lib/app-context';
export default function TabLayout() { const { t } = useApp(); return <Tabs screenOptions={{ headerShown: false }}><Tabs.Screen name="index" options={{ title: t('map') }} /><Tabs.Screen name="quests" options={{ title: t('quests') }} /><Tabs.Screen name="league" options={{ title: t('league') }} /><Tabs.Screen name="profile" options={{ title: t('profile') }} /></Tabs>; }
