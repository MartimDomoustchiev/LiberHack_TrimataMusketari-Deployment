import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useApp } from '@/lib/app-context';
import { calculateProgress } from '@/lib/progress';
import { theme } from '@/theme';

export const webUrl = process.env.EXPO_PUBLIC_WEB_URL;
export async function openWeb(path: string) { if (webUrl) await Linking.openURL(`${webUrl.replace(/\/$/, '')}${path}`); }
export function WebButton({ title, path }: { title: string; path: string }) { return webUrl ? <Button title={title} onPress={() => void openWeb(path)} /> : <Text>Missing EXPO_PUBLIC_WEB_URL.</Text>; }
export function Screen({ children }: { children: React.ReactNode }) { return <ScrollView contentContainerStyle={styles.screen}>{children}</ScrollView>; }
export function Heading({ children }: { children: React.ReactNode }) { return <Text style={styles.heading}>{children}</Text>; }
export function Label({ children }: { children: React.ReactNode }) { return <Text style={styles.text}>{children}</Text>; }
export function Status() { const { data, t } = useApp(); if (!data) return null; const p = calculateProgress(data); return <View style={styles.status}><Label>{t('streak')}: {p.streak} · XP: {p.xp} · {t('level')}: {p.level}</Label></View>; }
const styles = StyleSheet.create({ screen: { padding: 20, gap: 14, backgroundColor: theme.background, flexGrow: 1 }, heading: { fontFamily: 'Onest_700Bold', fontSize: 24, color: theme.ink }, text: { fontFamily: 'Onest_400Regular', fontSize: 16, color: theme.ink }, status: { paddingBottom: 8, borderBottomWidth: 1, borderColor: theme.border } });
