import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, ScrollView, Text, View } from 'react-native';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';
import { Feedback } from './controls';
import { PROFILE_COLUMNS, type SettingsProfile } from './profile';
import { strings } from './strings';

type Props = {
  children: (profile: SettingsProfile, reload: () => Promise<void>) => ReactNode;
};

function UserProfile({ userId, children }: Props & { userId: string }) {
  const s = useFeatureStrings(strings);
  const [profile, setProfile] = useState<SettingsProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);

  const reload = useCallback(async () => {
    const current = ++request.current;
    setFailed(false);
    try {
      const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS)
        .eq('id', userId).single<SettingsProfile>();
      if (error) throw error;
      if (current === request.current) setProfile(data);
    } catch {
      if (current === request.current) setFailed(true);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void reload();
    // A photo changed in the browser should be visible when the user comes back.
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reload();
    });
    return () => {
      request.current++;
      subscription.remove();
    };
  }, [reload]));

  return (
    // taps on chips and buttons work while the keyboard is open; the keyboard never covers the field
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      {failed && (
        <View style={{ gap: 8 }}>
          <Feedback error message={s.loadError} />
          <Action secondary label={s.retry} onPress={reload} />
        </View>
      )}
      {!profile && !failed && (
        <View style={styles.row}>
          <ActivityIndicator color={theme.brand} />
          <Text style={styles.muted}>{s.loading}</Text>
        </View>
      )}
      {profile && children(profile, reload)}
    </ScrollView>
  );
}

export function ProfileLoader({ children }: Props) {
  const { session } = useApp();
  return session ? <UserProfile key={session.user.id} userId={session.user.id}>{children}</UserProfile> : null;
}
