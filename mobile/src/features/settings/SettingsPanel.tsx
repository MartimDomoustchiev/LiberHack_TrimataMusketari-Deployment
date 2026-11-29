import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import type { Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';
import { Choice, Divider, Feedback, Heading, local as controls, ValueRow, WebsiteLink } from './controls';
import { avatarUrl, discoverableFields, displayValue, initials, type SettingsProfile } from './profile';
import { ProfileEditor } from './ProfileEditor';
import { strings } from './strings';
import { useProfileAction } from './useProfileAction';

type PanelProps = { profile: SettingsProfile; reload: () => Promise<void> };

// react-native-web paints the "on" thumb with its own teal unless told otherwise (prop not in the RN types)
const webThumb = { activeThumbColor: '#ffffff' } as object;

const local = StyleSheet.create({
  avatar: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: theme.lavender,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  initials: { fontFamily: 'Onest_700Bold', fontSize: 24, color: theme.violet },
  switchRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1,
  },
  label: { fontFamily: 'Onest_600SemiBold', fontSize: 13, color: theme.muted },
});

/** Website: AvatarEditor. Choosing a new photo needs an image picker, so that part opens the website. */
function Photo({ profile, reload }: PanelProps) {
  const s = useFeatureStrings(strings);
  const action = useProfileAction();
  const [saved, setSaved] = useState('');
  const [failedUri, setFailedUri] = useState<string>();
  const uri = avatarUrl(profile.avatar_path);
  async function remove() {
    setSaved('');
    await action.submit('removeAvatar', {}, async reply => {
      if (reply.kind !== 'ok') {
        action.setError(s.saveError);
        return;
      }
      await reload();
      setSaved(s.removed);
    });
  }
  return (
    <Card>
      <Heading>{s.photo}</Heading>
      <View style={styles.row}>
        <View style={local.avatar}>
          {uri && failedUri !== uri ? (
            <Image accessibilityLabel={s.photo} style={{ width: 72, height: 72 }} source={{ uri }}
              onError={() => setFailedUri(uri)} />
          ) : (
            <Text accessible={false} style={local.initials}>{initials(profile.full_name)}</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.bold}>{profile.full_name}</Text>
          <Text style={styles.muted}>{s.photoHint}</Text>
        </View>
      </View>
      <Feedback error message={action.error} />
      <Feedback message={saved} />
      <WebsiteLink path="/settings#photo-title" label={s.changePhoto} />
      {profile.avatar_path ? (
        <Action secondary label={action.busy ? s.removing : s.removePhoto} disabled={action.busy}
          onPress={remove} />
      ) : null}
    </Card>
  );
}

/** Website: DiscoverableSwitch. Saves as soon as it changes; there is no Save button. */
function Discoverable({ profile, reload }: PanelProps) {
  const s = useFeatureStrings(strings);
  const action = useProfileAction();
  const [pending, setPending] = useState<boolean | null>(null);
  const [message, setMessage] = useState('');
  const visible = pending ?? profile.is_discoverable;
  async function toggle() {
    if (action.busy) return;
    const next = !visible;
    setMessage('');
    setPending(next);
    await action.submit('updateDiscoverable', discoverableFields(next), async reply => {
      if (reply.kind !== 'ok') {
        action.setError(s.saveError);
        return;
      }
      await reload();
      setMessage(reply.message || s.saved);
    });
    setPending(null);
  }
  return (
    <View style={{ gap: 10 }}>
      <Pressable accessibilityRole="switch" accessibilityLabel={s.discover} accessibilityHint={s.discoverBody}
        accessibilityState={{ checked: visible, busy: action.busy }} disabled={action.busy} onPress={toggle}
        style={[local.switchRow, visible
          ? { borderColor: theme.violet, backgroundColor: theme.lavender }
          : { borderColor: theme.border, backgroundColor: theme.background }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.bold}>{s.discover}</Text>
          <Text style={styles.muted}>{s.discoverBody}</Text>
        </View>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch accessible={false} focusable={false} tabIndex={-1} value={visible}
            trackColor={{ true: theme.brand, false: theme.trail }} thumbColor="#ffffff" {...webThumb} />
        </View>
      </Pressable>
      <Feedback error message={action.error} />
      {action.busy ? <Text style={styles.muted}>{s.saving}</Text> : <Feedback message={message} />}
    </View>
  );
}

function Appearance({ profile, reload }: PanelProps) {
  const { language, setLanguage } = useApp();
  const s = useFeatureStrings(strings);
  const [failed, setFailed] = useState(false);
  async function choose(value: Language) {
    setFailed(false);
    try {
      await setLanguage(value);
    } catch {
      setFailed(true);
    }
  }
  return (
    <Card>
      <Heading sub={s.appearanceSub}>{s.appearance}</Heading>
      <Text style={local.label}>{s.language}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={s.language} style={controls.chips}>
        {(['bg', 'en'] as const).map(value => (
          <Choice key={value} lang={value} label={s[value]} selected={value === language}
            onPress={() => void choose(value)} />
        ))}
      </View>
      {failed && <Feedback error message={s.saveError} />}
      <Discoverable profile={profile} reload={reload} />
    </Card>
  );
}

function Account({ profile, reload }: PanelProps) {
  const s = useFeatureStrings(strings);
  const { session } = useApp();
  return (
    <Card>
      <Heading sub={s.accountSub}>{s.account}</Heading>
      <ProfileEditor section="name" profile={profile} reload={reload} />
      <Divider />
      <ValueRow label={s.email} value={session?.user.email ?? ''} />
      <WebsiteLink path="/settings#account-title" label={s.changeEmail} />
      <Divider />
      <Text style={styles.bold}>{s.password}</Text>
      <WebsiteLink path="/settings#account-title" label={s.changePassword} />
      <Text style={styles.muted}>{s.webHint}</Text>
    </Card>
  );
}

function Session() {
  const s = useFeatureStrings(strings);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setBusy(true);
    setFailed(false);
    // this device only, as the website's wording says; the app returns to sign-in on its own
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <Card>
      <Heading sub={s.sessionBody}>{s.session}</Heading>
      <Pressable accessibilityRole="button" accessibilityLabel={s.signOut} disabled={busy}
        accessibilityState={{ disabled: busy }} onPress={() => void signOut()}
        style={{ minHeight: 48, borderRadius: 14, borderWidth: 2, borderColor: theme.danger,
          alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
        <Text style={[styles.bold, { color: theme.danger }]}>{busy ? s.signingOut : s.signOut}</Text>
      </Pressable>
      {failed && <Feedback error message={s.saveError} />}
    </Card>
  );
}

export function SettingsPanel({ profile, reload }: PanelProps) {
  const s = useFeatureStrings(strings);
  return (
    <>
      <Text style={styles.muted}>{s.sub}</Text>
      <Photo profile={profile} reload={reload} />
      <Card>
        <Heading sub={s.profileSub}>{s.profile}</Heading>
        <ProfileEditor section="profile" profile={profile} reload={reload} />
      </Card>
      <Card>
        <Heading sub={s.companyLinkSub}>{s.company}</Heading>
        <ValueRow label={s.companyLabel} value={displayValue((profile.company_name ?? '').trim(), s.notSet)} />
        <Action secondary label={(profile.company_name ?? '').trim() ? s.manageCompany : s.addCompany}
          onPress={() => router.push('/company/settings')} />
      </Card>
      <Account profile={profile} reload={reload} />
      <Appearance profile={profile} reload={reload} />
      <Session />
      <Card>
        <Heading sub={s.dangerBody}>{s.danger}</Heading>
        <WebsiteLink path="/settings#danger-title" label={s.deleteAccount} danger />
      </Card>
    </>
  );
}
