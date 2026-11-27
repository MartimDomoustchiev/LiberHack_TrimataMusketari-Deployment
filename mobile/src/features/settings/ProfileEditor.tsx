import { useState } from 'react';
import { View } from 'react-native';
import { Action } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { Feedback, Fields, ValueRow } from './controls';
import {
  displayValue, formFields, nameErrorKey, nameKeys, nameProblem, profileDraft, profileKeys,
  type Draft, type SettingsProfile,
} from './profile';
import { strings } from './strings';
import { useProfileAction } from './useProfileAction';

/**
 * One editor for a section of the website's settings page: closed it shows the values, open it shows the
 * form (website: InlineEditor). `name` saves with changeName, `profile` with updateSettings.
 */
export function ProfileEditor({ section, profile, reload }: {
  section: 'name' | 'profile'; profile: SettingsProfile; reload: () => Promise<void>;
}) {
  const s = useFeatureStrings(strings);
  const { refresh } = useApp();
  const action = useProfileAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState('');
  const isName = section === 'name';
  const keys = isName ? nameKeys : profileKeys;

  function open() {
    setSaved('');
    action.setError('');
    setDraft(profileDraft(profile));
  }

  async function save() {
    if (!draft) return;
    const problem = isName ? nameProblem(draft) : null;
    if (problem) {
      action.setError(s[nameErrorKey[problem]]);
      return;
    }
    await action.submit(isName ? 'changeName' : 'updateSettings', formFields(draft, keys), async reply => {
      if (reply.kind !== 'ok') {
        action.setError(s.saveError);
        return;
      }
      await reload();
      // the rest of the app greets the person by first name
      if (isName) void refresh();
      setDraft(null);
      setSaved(reply.message || s.saved);
    });
  }

  if (draft) {
    return (
      <View style={{ gap: 14 }}>
        <Fields keys={keys} draft={draft} disabled={action.busy}
          change={(key, value) => setDraft(previous => previous && { ...previous, [key]: value })} />
        <Feedback error message={action.error} />
        <View style={{ gap: 4 }}>
          <Action label={action.busy ? s.saving : isName ? s.nameSave : s.save} disabled={action.busy}
            onPress={save} />
          <Action secondary label={s.cancel} disabled={action.busy} onPress={() => setDraft(null)} />
        </View>
      </View>
    );
  }

  const current = profileDraft(profile);
  return (
    <View style={{ gap: 12 }}>
      {isName
        ? <ValueRow label={s.name} value={profile.full_name} />
        : profileKeys.map(key => (
          <ValueRow key={key} label={s[key]} value={displayValue(current[key], s.notSet)} />
        ))}
      <Feedback message={saved} />
      <Action secondary label={isName ? s.editName : s.editProfile} onPress={open} />
    </View>
  );
}
