import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { Field } from './Field';
import { CvIcon, type CvIconName } from './icons';
import { limits, moveBullet, removeBullet, updateBullet, type Cv, type Source } from './model';
import { CardTitle, CvPage, Notice, useSubmission } from './page';
import { saveDraft } from './save';
import { strings } from './strings';

type LineButtonProps = {
  label: string;
  icon: CvIconName;
  text?: string;
  danger?: boolean;
  disabled: boolean;
  onPress: () => void;
};

function LineButton({ label, icon, text, danger = false, disabled, onPress }: LineButtonProps) {
  const color = disabled ? theme.border : danger ? theme.danger : theme.brand;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({
        minWidth: 44, minHeight: 44, paddingHorizontal: text ? 10 : 0, borderRadius: 12,
        flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? theme.softOrange : 'transparent',
      })}>
      <CvIcon name={icon} color={color} />
      {!!text && <Text style={[styles.bold, { fontSize: 14, color, flexShrink: 1 }]}>{text}</Text>}
    </Pressable>
  );
}

function EditForm({ cv, achievements }: { cv: Cv; achievements: Source[] }) {
  const s = useFeatureStrings(strings);
  const { language } = useApp();
  const [summary, setSummary] = useState(cv.summary);
  const [bullets, setBullets] = useState(cv.bullets);
  const [skills, setSkills] = useState(cv.skills.join(', '));
  const { pending, error, submit } = useSubmission();
  const titles = new Map(achievements.map(source => [source.id, source.title]));

  async function save() {
    const result = await submit(() => saveDraft({ summary, bullets, skills }, language));
    if (result?.kind === 'ok') router.dismissTo({ pathname: '/cv', params: { notice: 'saved' } });
  }

  return (
    <>
      <Card style={{ gap: 12 }}>
        <CardTitle icon="pencil">{s.summary}</CardTitle>
        <Field accessibilityLabel={s.summary} value={summary} maxLength={limits.summary} lines={5}
          editable={!pending} onChangeText={setSummary} />
      </Card>

      <Card style={{ gap: 12 }}>
        <CardTitle icon="book">{s.experience}</CardTitle>
        {bullets.length > 0 ? <Text style={styles.muted}>{s.bulletsHint}</Text>
          : <Text style={styles.muted}>{s.emptyLines}</Text>}
        {bullets.map((bullet, index) => {
          const id = bullet.achievement_id;
          const source = s.from(titles.get(id) ?? '');
          return (
            <View key={id} style={{
              gap: 6, paddingTop: 12, borderTopWidth: index === 0 ? 0 : 1, borderColor: theme.border,
            }}>
              <Text style={[styles.muted, { fontFamily: 'Onest_600SemiBold' }]}>{source}</Text>
              <Field accessibilityLabel={source} value={bullet.text} maxLength={limits.bullet} editable={!pending}
                onChangeText={text => setBullets(previous => updateBullet(previous, id, text))} />
              <View style={[styles.row, { gap: 4, flexWrap: 'wrap' }]}>
                <LineButton label={`${s.up}: ${source}`} icon="up" disabled={pending || index === 0}
                  onPress={() => setBullets(previous => moveBullet(previous, index, -1))} />
                <LineButton label={`${s.down}: ${source}`} icon="down"
                  disabled={pending || index === bullets.length - 1}
                  onPress={() => setBullets(previous => moveBullet(previous, index, 1))} />
                <View style={{ flex: 1 }} />
                <LineButton label={`${s.remove}: ${source}`} icon="trash" text={s.remove} danger disabled={pending}
                  onPress={() => setBullets(previous => removeBullet(previous, id))} />
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={{ gap: 12 }}>
        <CardTitle icon="sparkles">{s.skills}</CardTitle>
        <Text style={styles.muted}>{s.skillsHint}</Text>
        <Field accessibilityLabel={s.skills} value={skills} maxLength={limits.skills} lines={2}
          editable={!pending} onChangeText={setSkills} />
      </Card>

      {!!error && <Notice error>{error}</Notice>}
      <Action label={pending ? s.saving : s.save} disabled={pending} onPress={() => void save()} />
      <Action label={s.cancel} secondary disabled={pending} onPress={() => router.dismissTo('/cv')} />
    </>
  );
}

export default function Editor() {
  const s = useFeatureStrings(strings);
  return (
    <CvPage title={s.edit}>
      {({ cv, achievements }) => (cv ? <EditForm cv={cv} achievements={achievements} /> : <Redirect href="/cv" />)}
    </CvPage>
  );
}
