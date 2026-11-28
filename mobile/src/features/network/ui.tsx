import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View, type ViewStyle } from 'react-native';
import { Card, styles } from '@/components';
import { theme } from '@/theme';
import { NetIcon, type NetIconName } from './icons';
import { initials, isVerified, NOTE_MAX, type Person, type Relationship } from './model';
import type { Labels } from './strings';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

export function Avatar({ name, uri, size = 52 }: { name: string; uri: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (uri && !failed) {
    return <Image source={{ uri }} style={[round, { backgroundColor: theme.border }]}
      accessibilityIgnoresInvertColors onError={() => setFailed(true)} />;
  }
  const tile = { backgroundColor: theme.softOrange, alignItems: 'center', justifyContent: 'center' } as const;
  const letters = { fontFamily: 'Onest_700Bold', fontSize: size * 0.36, color: theme.brand };
  return <View style={[round, tile]}>
    <Text style={letters}>{initials(name)}</Text>
  </View>;
}

type Tone = 'brand' | 'violet' | 'neutral' | 'success' | 'cream';
const tones: Record<Tone, { bg: string; fg: string }> = {
  brand: { bg: theme.softOrange, fg: theme.brand },
  violet: { bg: theme.lavender, fg: '#4b3bb0' },
  neutral: { bg: theme.background, fg: theme.text },
  success: { bg: theme.successBg, fg: theme.success },
  cream: { bg: theme.cream, fg: theme.brand },
};

export function Tag({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: NetIconName }) {
  const color = tones[tone];
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: color.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: tone === 'neutral' ? 1 : 0, borderColor: theme.border }}>
    {icon && <NetIcon name={icon} size={13} color={color.fg} />}
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 12, color: color.fg }}>{label}</Text>
  </View>;
}

export function Tags({ items, tone }: { items: string[]; tone?: Tone }) {
  if (!items.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
    {items.map(item => <Tag key={item} label={item} tone={tone} />)}
  </View>;
}

type Variant = 'primary' | 'soft' | 'ghost' | 'danger';

export function Button({ label, onPress, variant = 'primary', icon, disabled, busy, grow, accessibilityLabel }: {
  label: string; onPress: () => void; variant?: Variant; icon?: NetIconName; disabled?: boolean;
  busy?: boolean; grow?: boolean; accessibilityLabel?: string;
}) {
  const palette = {
    primary: { bg: theme.brand, fg: '#fff' },
    soft: { bg: theme.softOrange, fg: theme.brand },
    ghost: { bg: 'transparent', fg: theme.muted },
    danger: { bg: theme.danger, fg: '#fff' },
  }[variant];
  const inactive = disabled || busy;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => ({
      minHeight: 44, paddingHorizontal: variant === 'ghost' ? 10 : 16, borderRadius: 14,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
      backgroundColor: palette.bg, opacity: inactive ? 0.6 : pressed ? 0.85 : 1,
      flexGrow: grow ? 1 : 0, flexShrink: 1,
    })}>
    {busy ? <ActivityIndicator size="small" color={palette.fg} />
      : icon ? <NetIcon name={icon} size={16} color={palette.fg} /> : null}
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 14, color: palette.fg, textAlign: 'center' }}>
      {label}
    </Text>
  </Pressable>;
}

export function Notice({ text, tone = 'neutral', icon, children }: {
  text: string; tone?: 'neutral' | 'error' | 'success' | 'warm'; icon?: NetIconName; children?: ReactNode;
}) {
  const color = {
    neutral: { bg: theme.background, fg: theme.text },
    error: { bg: theme.dangerBg, fg: theme.danger },
    success: { bg: theme.successBg, fg: theme.success },
    warm: { bg: theme.cream, fg: theme.ink },
  }[tone];
  return <View accessibilityRole={tone === 'error' ? 'alert' : undefined}
    style={{ backgroundColor: color.bg, borderRadius: 14, padding: 12, gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      {icon && <View style={{ paddingTop: 1 }}><NetIcon name={icon} size={17} color={color.fg} /></View>}
      <Text style={{ flex: 1, fontFamily: 'Onest_600SemiBold', fontSize: 13, lineHeight: 19, color: color.fg }}>
        {text}
      </Text>
    </View>
    {children}
  </View>;
}

export function Field({ value, onChange, placeholder, label, max, multiline, onSubmit, icon }: {
  value: string; onChange: (text: string) => void; placeholder: string; label: string; max: number;
  multiline?: boolean; onSubmit?: () => void; icon?: NetIconName;
}) {
  return <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', gap: 8,
    backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 14,
    paddingHorizontal: 12, minHeight: 48 }}>
    {icon && <NetIcon name={icon} size={18} color={theme.muted} />}
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={label}
      placeholderTextColor={theme.muted} maxLength={max} multiline={multiline} onSubmitEditing={onSubmit}
      returnKeyType={multiline ? 'default' : 'search'}
      style={{ flex: 1, fontFamily: 'Onest_400Regular', fontSize: 15, color: theme.ink, paddingVertical: 12,
        minHeight: multiline ? 72 : undefined, textAlignVertical: multiline ? 'top' : 'center' }} />
  </View>;
}

export function Segments<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string; badge?: number }[]; onChange: (value: T) => void;
}) {
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4,
    backgroundColor: theme.cream, borderRadius: 16, borderWidth: 1, borderColor: theme.border }}>
    {options.map(option => {
      const active = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: active }}
        accessibilityLabel={option.badge ? `${option.label}, ${option.badge}` : option.label}
        onPress={() => onChange(option.value)}
        style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
          flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingHorizontal: 2, paddingVertical: 4,
          backgroundColor: active ? theme.card : 'transparent',
          shadowColor: theme.ink, shadowOpacity: active ? 0.06 : 0, shadowRadius: 4,
          shadowOffset: { width: 0, height: 1 }, elevation: active ? 1 : 0 }}>
        <Text style={{ flexShrink: 1, textAlign: 'center', fontFamily: active ? 'Onest_700Bold' : 'Onest_600SemiBold', fontSize: 13,
          color: active ? theme.ink : theme.muted }}>{option.label}</Text>
        {!!option.badge && <View style={{ minWidth: 18, minHeight: 18, borderRadius: 9, paddingHorizontal: 5,
          backgroundColor: theme.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 11, color: '#fff' }}>{option.badge}</Text>
        </View>}
      </Pressable>;
    })}
  </View>;
}

export function SectionTitle({ children, count }: { children: string; count?: number }) {
  return <Text accessibilityRole="header" style={styles.title}>
    {children}{count !== undefined ? <Text style={{ color: theme.muted }}>{` (${count})`}</Text> : null}
  </Text>;
}

export function CenteredState({ text, actionLabel, onAction, loading }: {
  text: string; actionLabel?: string; onAction?: () => void; loading?: boolean;
}) {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
    {loading && <ActivityIndicator color={theme.brand} />}
    <Text style={{ ...styles.text, textAlign: 'center' }}>{text}</Text>
    {actionLabel && onAction && <Button label={actionLabel} onPress={onAction} />}
  </View>;
}

export type Feedback = { tone: 'success' | 'error'; text: string };

export function FeedbackLine({ feedback }: { feedback?: Feedback }) {
  if (!feedback) return null;
  const color = feedback.tone === 'error' ? theme.danger : theme.success;
  const role = feedback.tone === 'error' ? 'alert' : undefined;
  return <View accessibilityLiveRegion="polite" accessibilityRole={role}
    style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
    <View style={{ paddingTop: 1 }}>
      <NetIcon name={feedback.tone === 'error' ? 'close' : 'check'} size={15} color={color} />
    </View>
    <Text style={{ flex: 1, fontFamily: 'Onest_600SemiBold', fontSize: 13, lineHeight: 18, color }}>
      {feedback.text}
    </Text>
  </View>;
}

const row: ViewStyle = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 };

/** Connect / pending / accept / message / remove for one person (website: ConnectionControls). */
export function ConnectionControls({ state, name, labels, busy, feedback, allowRemove = false,
  onSend, onRespond, onRemove, onMessage }: {
  state: Relationship; name: string; labels: Labels; busy: boolean; feedback?: Feedback; allowRemove?: boolean;
  onSend: (note: string) => Promise<boolean>; onRespond: (accept: boolean) => void;
  onRemove: () => void; onMessage: () => void;
}) {
  const [composing, setComposing] = useState(false);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    setComposing(false);
    setConfirming(false);
  }, [state.kind]);

  async function send() {
    if (await onSend(note)) setNote('');
  }

  let body: ReactNode = null;
  if (state.kind === 'connected') {
    body = confirming
      ? <View style={{ gap: 10, backgroundColor: theme.dangerBg, borderRadius: 14, padding: 12 }}>
        <Text style={{ ...styles.bold, color: theme.ink }}>{labels.confirmRemove(name)}</Text>
        <Text style={styles.muted}>{labels.confirmRemoveBody}</Text>
        <View style={row}>
          <Button variant="danger" label={labels.confirmRemoveYes} busy={busy} onPress={onRemove} />
          <Button variant="ghost" label={labels.keep} disabled={busy} onPress={() => setConfirming(false)} />
        </View>
      </View>
      : <View style={row}>
        <Button variant="soft" icon="chat" label={labels.message} onPress={onMessage} />
        <Tag tone="success" icon="check" label={labels.connected} />
        {allowRemove && <Button variant="ghost" label={labels.remove} disabled={busy}
          onPress={() => setConfirming(true)} />}
      </View>;
  } else if (state.kind === 'sent') {
    body = <View style={row}>
      <Tag tone="cream" icon="time" label={labels.pending} />
      {state.cancellable && <Button variant="ghost" label={labels.withdraw} busy={busy} onPress={onRemove}
        accessibilityLabel={`${labels.withdraw}: ${labels.pending}`} />}
    </View>;
  } else if (state.kind === 'incoming') {
    body = <View style={{ gap: 8 }}>
      <Text style={{ ...styles.bold, fontSize: 13, color: theme.brand }}>{labels.theyAsked}</Text>
      {!!state.note && <Text style={{ ...styles.text, fontStyle: 'italic', backgroundColor: theme.background,
        borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>“{state.note}”</Text>}
      <View style={row}>
        <Button icon="check" label={labels.accept} busy={busy} onPress={() => onRespond(true)} />
        {!state.declinedBefore && <Button variant="ghost" icon="close" label={labels.decline} disabled={busy}
          onPress={() => onRespond(false)} />}
      </View>
    </View>;
  } else if (composing) {
    body = <View style={{ gap: 8 }}>
      <Field value={note} onChange={setNote} placeholder={labels.notePh} label={labels.notePh} max={NOTE_MAX}
        multiline />
      <View style={row}>
        <Button label={busy ? labels.sending : labels.sendRequest} busy={busy} onPress={() => void send()} />
        <Button variant="ghost" label={labels.dismiss} disabled={busy} onPress={() => setComposing(false)} />
      </View>
    </View>;
  } else {
    body = <View style={row}>
      <Button variant="soft" icon="person-add" label={labels.connect} onPress={() => setComposing(true)}
        accessibilityLabel={`${labels.connect}: ${name}`} />
    </View>;
  }
  return <View style={{ gap: 8 }}>{body}<FeedbackLine feedback={feedback} /></View>;
}

/** One person, as the website's PersonCard: photo, name, headline, city, dream, match tags, controls. */
export function PersonCard({ person, name, avatar, labels, tags, onOpen, children }: {
  person: Person; name: string; avatar: string | null; labels: Labels; tags?: string[];
  onOpen: () => void; children?: ReactNode;
}) {
  const verified = person.role === 'experienced' && isVerified(person);
  return <Card>
    <Pressable accessibilityRole="link" accessibilityLabel={labels.openProfile(name)} onPress={onOpen}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1,
      })}>
      <Avatar name={name} uri={avatar} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text numberOfLines={1} style={{ ...styles.title, fontSize: 17, flexShrink: 1 }}>{name}</Text>
          {verified && <View accessibilityLabel={labels.verified} accessibilityRole="image">
            <NetIcon name="verified" size={16} color={theme.violet} />
          </View>}
        </View>
        <Text numberOfLines={1} style={styles.muted}>{person.headline || labels.roles[person.role]}</Text>
        {!!person.city && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <NetIcon name="location" size={12} color={theme.muted} />
          <Text numberOfLines={1} style={{ ...styles.muted, fontSize: 12, fontFamily: 'Onest_600SemiBold' }}>
            {person.city}
          </Text>
        </View>}
      </View>
      <NetIcon name="chevron" size={18} color={theme.muted} />
    </Pressable>
    {!!person.dream && <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
      <View style={{ paddingTop: 1 }}><NetIcon name="sparkles" size={13} color={theme.orange} /></View>
      <Text style={{ ...styles.muted, flex: 1 }}>{person.dream}</Text>
    </View>}
    {tags && <Tags items={tags} tone="violet" />}
    {children}
  </Card>;
}
