import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Action, Card, ProgressBar, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadPath } from './data';
import {
  isDreamTooShort, isStepTitleTooShort, LIMITS, linkedByStep, nextStepId, stepsToTranslate, withPendingDone,
  type PathStep,
} from './model';
import { strings } from './strings';
import {
  Busy, DeleteControl, Field, Glyph, IconButton, layout, LoadFailure, Loading, Notice, Page, Result, TextButton, Tile,
} from './ui';
import { useProgressScreen, type Feedback } from './useProgressScreen';

// Like the website's "Not now" cookie: the translate banner stays hidden until the app language changes.
const DISMISS_KEY = 'progress.translateDismissed';

function StepToggle({ step, index, isNext, disabled, onPress }: {
  step: PathStep;
  index: number;
  isNext: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const l = useFeatureStrings(strings);
  const background = step.done ? theme.orange : isNext ? theme.lavender : theme.card;
  const border = step.done ? theme.orange : isNext ? theme.brand : theme.border;
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: step.done, disabled }}
    accessibilityLabel={step.done ? l.markNotDone(step.title) : l.markDone(step.title)}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 2,
      borderColor: border,
      backgroundColor: background,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: pressed ? 0.75 : 1,
    })}>
    {step.done
      ? <Glyph name="check" size={20} color="#fff" weight={2.6} />
      : <Text style={[styles.bold, { color: isNext ? theme.brand : theme.muted }]}>{index + 1}</Text>}
  </Pressable>;
}

function Badge({ text, tone }: { text: string; tone: 'next' | 'done' }) {
  const colors = tone === 'next'
    ? { backgroundColor: theme.lavender, color: theme.violet }
    : { backgroundColor: theme.softOrange, color: theme.ember };
  return <Text style={[colors, {
    fontFamily: 'Onest_600SemiBold', fontSize: 12, paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: 999, overflow: 'hidden',
  }]}>{text}</Text>;
}

function StepEditor({ step, busy, onSave, onCancel }: {
  step: PathStep;
  busy: boolean;
  onSave: (title: string, description: string) => void;
  onCancel: () => void;
}) {
  const l = useFeatureStrings(strings);
  const [title, setTitle] = useState(step.title);
  const [description, setDescription] = useState(step.description);
  const [invalid, setInvalid] = useState(false);
  return <View style={{ gap: 12 }}>
    <Field label={l.stepTitle} value={title} maxLength={LIMITS.stepTitle} error={invalid} editable={!busy}
      onChangeText={value => { setTitle(value); setInvalid(false); }} />
    <Field label={l.stepDescription} value={description} maxLength={LIMITS.stepDescription} multiline
      editable={!busy} onChangeText={setDescription} />
    {invalid ? <Notice text={l.stepTitleError} tone="error" /> : null}
    <View style={layout.wrap}>
      <TextButton label={busy ? l.saving : l.saveStep} filled disabled={busy} onPress={() => {
        if (isStepTitleTooShort(title)) setInvalid(true);
        else onSave(title, description);
      }} />
      <TextButton label={l.cancel} disabled={busy} onPress={onCancel} />
    </View>
  </View>;
}

type StepActions = {
  toggle: (step: PathStep) => void;
  move: (step: PathStep, direction: 'up' | 'down') => void;
  save: (step: PathStep, title: string, description: string) => Promise<boolean>;
  remove: (step: PathStep) => Promise<boolean>;
  log: (step: PathStep) => void;
};

function StepRow({ step, index, last, isNext, linked, busy, feedback, actions }: {
  step: PathStep;
  index: number;
  last: boolean;
  isNext: boolean;
  linked: { id: string; title: string }[];
  busy: boolean;
  feedback: Feedback | null;
  actions: StepActions;
}) {
  const l = useFeatureStrings(strings);
  const [editing, setEditing] = useState(false);
  const border = isNext ? theme.brand : step.done ? theme.softOrange : theme.border;
  return <View style={{ flexDirection: 'row', gap: 12 }}>
    <View style={{ alignItems: 'center', width: 44 }}>
      <StepToggle step={step} index={index} isNext={isNext} disabled={busy} onPress={() => actions.toggle(step)} />
      {!last ? <View style={{
        flex: 1, width: 3, borderRadius: 2, marginTop: 6, marginBottom: -10,
        backgroundColor: step.done ? theme.orange : theme.border,
      }} /> : null}
    </View>
    <Card style={{ flex: 1, borderColor: border, borderWidth: isNext ? 2 : 1 }}>
      {editing
        ? <StepEditor step={step} busy={busy} onCancel={() => setEditing(false)} onSave={async (title, description) => {
          if (await actions.save(step, title, description)) setEditing(false);
        }} />
        : <>
          <View style={[styles.row, { alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }]}>
            <Text style={[styles.title, { flexGrow: 1, flexShrink: 1, flexBasis: 140, fontSize: 17, lineHeight: 23 },
              step.done && { color: theme.muted }]}>{step.title}</Text>
            {isNext ? <Badge text={l.nextUp} tone="next" /> : null}
            {step.done ? <Badge text={l.done} tone="done" /> : null}
          </View>
          {step.description
            ? <Text style={[styles.text, { fontSize: 14, lineHeight: 20, color: theme.muted }]}>{step.description}</Text>
            : null}
          {linked.length
            ? <View style={layout.wrap}>
              {linked.map(item => <View key={item.id} style={[styles.row, {
                gap: 6, backgroundColor: theme.successBg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
                maxWidth: '100%',
              }]}>
                <Glyph name="award" size={14} color={theme.success} />
                <Text style={{
                  fontFamily: 'Onest_600SemiBold', fontSize: 13, color: theme.success, flexShrink: 1,
                }}>{item.title}</Text>
              </View>)}
            </View>
            : null}
          <Result feedback={feedback} place={`s:${step.id}`} />
          <TextButton label={l.logAchievement} a11y={l.logForStep(step.title)} icon="plus" disabled={busy}
            onPress={() => actions.log(step)} />
          <View style={layout.wrap}>
            <IconButton icon="up" label={l.moveUp(step.title)} disabled={busy || index === 0}
              onPress={() => actions.move(step, 'up')} />
            <IconButton icon="down" label={l.moveDown(step.title)} disabled={busy || last}
              onPress={() => actions.move(step, 'down')} />
            <IconButton icon="pencil" label={l.editStepA11y(step.title)} disabled={busy}
              onPress={() => setEditing(true)} />
            <DeleteControl title={step.title} disabled={busy} onDelete={() => actions.remove(step)} />
          </View>
        </>}
    </Card>
  </View>;
}

function DreamForm({ hasPath, initial, busy, building, feedback, onSubmit }: {
  hasPath: boolean;
  initial: string;
  busy: boolean;
  building: boolean;
  feedback: Feedback | null;
  onSubmit: (dream: string) => void;
}) {
  const l = useFeatureStrings(strings);
  const [dream, setDream] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setDream(initial), [initial]);

  function start() {
    if (isDreamTooShort(dream)) {
      setInvalid(true);
      return;
    }
    if (hasPath) setConfirming(true);
    else onSubmit(dream);
  }

  return <Card style={{ gap: 14 }}>
    <View style={[styles.row, { gap: 12 }]}>
      <Tile icon="sparkle" tone={hasPath ? 'orange' : 'violet'} />
      <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>
        {hasPath ? l.changeDream : l.pickDream}
      </Text>
    </View>
    <Text style={[styles.muted, { fontSize: 14, lineHeight: 20 }]}>{hasPath ? l.changeNote : l.pickDreamBody}</Text>
    <Field label={l.dreamCareer} value={dream} placeholder={l.dreamHint} maxLength={LIMITS.dream}
      error={invalid} editable={!busy && !confirming}
      onChangeText={value => { setDream(value); setInvalid(false); }} />
    {invalid ? <Notice text={l.dreamError} tone="error" /> : null}
    <Result feedback={feedback} place="dream" />
    {building ? <Busy text={l.building} /> : null}
    {confirming && !building
      ? <View style={{ gap: 10 }}>
        <Notice text={l.confirmNewPath} tone="warning" />
        <Action label={l.yesNewPath} disabled={busy} onPress={() => {
          setConfirming(false);
          onSubmit(dream);
        }} />
        <Action label={l.cancel} secondary disabled={busy} onPress={() => setConfirming(false)} />
      </View>
      : null}
    {!confirming && !building
      ? <Action label={hasPath ? l.newPath : l.createPath} disabled={busy} onPress={start} />
      : null}
  </Card>;
}

function AddStep({ busy, feedback, onAdd }: {
  busy: boolean;
  feedback: Feedback | null;
  onAdd: (title: string) => Promise<boolean>;
}) {
  const l = useFeatureStrings(strings);
  const [title, setTitle] = useState('');
  const [invalid, setInvalid] = useState(false);
  return <Card style={{ gap: 14 }}>
    <View style={[styles.row, { gap: 12 }]}>
      <Tile icon="plus" tone="green" />
      <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{l.addOwn}</Text>
    </View>
    <Field label={l.stepTitle} value={title} placeholder={l.stepHint} maxLength={LIMITS.stepTitle}
      error={invalid} editable={!busy} onChangeText={value => { setTitle(value); setInvalid(false); }} />
    {invalid ? <Notice text={l.stepTitleError} tone="error" /> : null}
    <Result feedback={feedback} place="add" />
    <Action label={l.addStep} disabled={busy} onPress={async () => {
      if (isStepTitleTooShort(title)) {
        setInvalid(true);
        return;
      }
      if (await onAdd(title.trim())) setTitle('');
    }} />
  </Card>;
}

export default function PathScreen() {
  const l = useFeatureStrings(strings);
  const router = useRouter();
  const { toggleStep } = useApp();
  const screen = useProgressScreen(loadPath);
  const { data, language, pending, busy, feedback } = screen;
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(DISMISS_KEY).then(setDismissed).catch(() => undefined);
  }, []);

  const steps = withPendingDone(data?.steps ?? [], ticks);
  const done = steps.filter(step => step.done).length;
  const nextId = nextStepId(steps);
  const linked = linkedByStep(data?.achievements ?? []);
  const toTranslate = dismissed === language ? 0 : stepsToTranslate(steps, language);

  // a success message whose part of the screen goes away is shown at the top instead
  function showAtTop(ok: boolean) {
    if (ok) screen.setFeedback(previous => previous && { ...previous, place: 'top' });
  }

  const actions: StepActions = {
    toggle: step => {
      const value = !step.done;
      setTicks(previous => ({ ...previous, [step.id]: value }));
      void screen.run(`s:${step.id}`, () => toggleStep(step.id, value)).finally(() => {
        setTicks(previous => {
          const rest = { ...previous };
          delete rest[step.id];
          return rest;
        });
      });
    },
    move: (step, direction) => {
      void screen.submit(`s:${step.id}`, 'moveStep', { id: step.id, direction });
    },
    save: (step, title, description) => screen.submit(
      `s:${step.id}`, 'updateStep', { step_id: step.id, title: title.trim(), description: description.trim() },
    ),
    remove: step => screen.submit('top', 'deleteStep', { id: step.id }, l.stepDeleted),
    log: step => router.push({ pathname: '/log/new', params: { step: step.id } }),
  };

  async function regenerate(dream: string) {
    const hadPath = !!data?.path;
    const ok = await screen.submit('dream', 'regeneratePath', { dream: dream.trim() });
    if (!hadPath) showAtTop(ok);
  }

  async function translate() {
    showAtTop(await screen.submit('translate', 'translatePath', {}));
  }

  function dismiss() {
    setDismissed(language);
    AsyncStorage.setItem(DISMISS_KEY, language).catch(() => undefined);
  }

  return <>
    <Stack.Screen options={{ title: l.path, headerBackButtonDisplayMode: 'minimal' }} />
    <Page refreshing={screen.pulling} onRefresh={() => void screen.pull()}>
      {!data && screen.loadError ? <LoadFailure retry={() => void screen.reload()} /> : null}
      {!data && !screen.loadError ? <Loading /> : null}
      {screen.loadError && data ? <Notice text={l.loadError} tone="error" /> : null}
      {data?.path
        ? <Card style={{ backgroundColor: theme.lavender, borderColor: theme.lavender }}>
          <View style={[styles.row, { gap: 12 }]}>
            <Tile icon="route" tone="violet" onTint />
            <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>
              {l.pathTo(data.path.dream)}
            </Text>
          </View>
          <Text style={[styles.muted, { fontSize: 14, lineHeight: 20 }]}>{l.pathSub}</Text>
          {steps.length
            ? <View style={{ gap: 8 }}>
              <Text style={[styles.bold, { fontSize: 14 }]}>{l.progress(done, steps.length)}</Text>
              <ProgressBar value={done / steps.length} />
            </View>
            : null}
        </Card>
        : null}
      <Result feedback={feedback} place="top" />
      {data && data.path && toTranslate > 0
        ? <Card style={{ backgroundColor: theme.cream, gap: 12 }}>
          <Text accessibilityRole="header" style={[styles.bold, { lineHeight: 21 }]}>{l.translateBanner}</Text>
          <Result feedback={feedback} place="translate" />
          {pending === 'translate'
            ? <Busy text={l.translating} />
            : <View style={layout.wrap}>
              <TextButton label={l.translate} filled disabled={busy} onPress={() => void translate()} />
              <TextButton label={l.dismiss} disabled={busy} onPress={dismiss} />
            </View>}
        </Card>
        : null}
      {data && data.path && !steps.length ? <Notice text={l.noSteps} tone="warning" /> : null}
      {data?.path
        ? <View style={{ gap: 14 }}>
          {steps.map((step, index) => <StepRow key={step.id} step={step} index={index}
            last={index === steps.length - 1} isNext={step.id === nextId} linked={linked.get(step.id) ?? []}
            busy={busy} feedback={feedback} actions={actions} />)}
        </View>
        : null}
      {data?.path
        ? <AddStep busy={busy} feedback={feedback} onAdd={title => screen.submit('add', 'addStep', { title }, l.stepAdded)} />
        : null}
      {data
        ? <DreamForm hasPath={!!data.path} initial={data.path?.dream ?? ''} busy={busy}
          building={pending === 'dream'} feedback={feedback} onSubmit={dream => void regenerate(dream)} />
        : null}
      {data?.path
        ? <View style={{ alignSelf: 'center' }}>
          <TextButton label={l.goLog} icon="award" link onPress={() => router.push('/log')} />
        </View>
        : null}
    </Page>
  </>;
}
