import type { ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme as c } from '@/theme';
import { listingMeta } from './format';
import { Glyph } from './icons';
import {
  companyInitials, daysAgo, isFresh, logoTone, matchTone, type ApplicationStatus, type ListingCard,
} from './listings';
import { postedLabel, strings } from './strings';

/** Soft background + ink pairs, like the website's tone classes (night, lagoon, sun, success…). */
export const tones = {
  night: { bg: c.cream, fg: c.ink },
  lagoon: { bg: c.lavender, fg: c.violet },
  sun: { bg: '#fff3d1', fg: '#7a5200' },
  success: { bg: c.successBg, fg: c.success },
  danger: { bg: c.dangerBg, fg: c.danger },
  quiet: { bg: c.cream, fg: c.muted },
  flame: { bg: c.softOrange, fg: c.ember },
  peach: { bg: c.softOrange, fg: c.ember },
};
export type Tone = keyof typeof tones;

const STATUS_TONE: Record<ApplicationStatus, Tone> = {
  applied: 'night', viewed: 'lagoon', interview: 'sun', offer: 'success', rejected: 'danger', withdrawn: 'quiet',
};
const LOGO_TONES: Tone[] = ['flame', 'lagoon', 'sun', 'night', 'success', 'peach'];
const MATCH_TONE = { good: 'success', fair: 'sun', low: 'night' } as const;

export const ui = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  input: {
    fontFamily: 'Onest_400Regular', fontSize: 16, color: c.ink, minHeight: 48, paddingHorizontal: 14,
    paddingVertical: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14,
  },
  label: { fontFamily: 'Onest_600SemiBold', fontSize: 12, letterSpacing: 0.4, color: c.muted,
    textTransform: 'uppercase' },
  small: { fontFamily: 'Onest_600SemiBold', fontSize: 13, color: c.ink },
});

/** Company "logo": initials on a stable colour. Decorative; the name is always shown next to it. */
export function Logo({ name, size = 46 }: { name: string; size?: number }) {
  const tone = tones[LOGO_TONES[logoTone(name, LOGO_TONES.length)]];
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{
    width: size, height: size, borderRadius: size * 0.3, backgroundColor: tone.bg, borderWidth: 1,
    borderColor: c.border, alignItems: 'center', justifyContent: 'center',
  }}>
    <Text style={{ fontFamily: 'Onest_700Bold', fontSize: size * 0.34, color: tone.fg }}>
      {companyInitials(name)}
    </Text>
  </View>;
}

export function Pill({ label, tone = 'night', icon }: { label: string; tone?: Tone; icon?: ReactNode }) {
  const t = tones[tone];
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: t.bg }}>
    {icon}
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 12.5, color: t.fg }}>{label}</Text>
  </View>;
}

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const s = useFeatureStrings(strings);
  return <Pill label={s.status[status]} tone={STATUS_TONE[status]} />;
}

export function MatchPill({ pct }: { pct: number }) {
  const s = useFeatureStrings(strings);
  return <Pill label={s.matchBadge(pct)} tone={MATCH_TONE[matchTone(pct)]} />;
}

/** Inline message under a form or action: calm green for success, red for errors. */
export function Notice({ message, error = false, children }: {
  message: string; error?: boolean; children?: ReactNode;
}) {
  const t = error ? tones.danger : tones.success;
  return <View accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
    style={{ backgroundColor: t.bg, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 6 }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <View style={{ paddingTop: 1 }}><Glyph name={error ? 'alert' : 'checkCircle'} size={18} color={t.fg} /></View>
      <Text style={{ flex: 1, fontFamily: 'Onest_600SemiBold', fontSize: 14, lineHeight: 20, color: t.fg }}>
        {message}
      </Text>
    </View>
    {children}
  </View>;
}

/** Small text button for links inside cards ("See your path", "Make my CV"). */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={8}
    style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
    <Text style={{ flexShrink: 1, fontFamily: 'Onest_700Bold', fontSize: 14, color: c.brand }}>{label}</Text>
    <Glyph name="chevron" size={16} color={c.brand} />
  </Pressable>;
}

/** Segmented switch (internships / jobs, applied / saved). */
export function Segmented<K extends string>({ options, value, onChange, label }: {
  options: { key: K; label: string }[]; value: K; onChange: (key: K) => void; label: string;
}) {
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={{
    flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: c.cream, gap: 4,
  }}>
    {options.map(option => {
      const active = option.key === value;
      return <Pressable key={option.key} accessibilityRole="tab" accessibilityLabel={option.label}
        accessibilityState={{ selected: active }} onPress={() => onChange(option.key)} style={{
          flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
          paddingHorizontal: 8, backgroundColor: active ? c.card : 'transparent',
          shadowColor: c.ink, shadowOpacity: active ? 0.08 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 },
        }}>
        <Text style={{ textAlign: 'center', fontFamily: active ? 'Onest_700Bold' : 'Onest_600SemiBold', fontSize: 14,
          color: active ? c.ink : c.muted }}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

/** Filter chip: a toggle, or (with `menu`) a button that opens a bottom sheet. */
export function Chip({ label, active, onPress, menu = false, accessibilityLabel }: {
  label: string; active: boolean; onPress: () => void; menu?: boolean; accessibilityLabel?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={menu ? undefined : { selected: active }} onPress={onPress} style={{
      minWidth: 44, minHeight: 44, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999, flexDirection: 'row', alignItems: 'center',
      gap: 6, borderWidth: 1, borderColor: active ? c.ink : c.border, backgroundColor: active ? c.ink : c.card,
    }}>
    {active && !menu && <Glyph name="check" size={15} color="#fff" />}
    <Text style={{ flexShrink: 1, fontFamily: 'Onest_600SemiBold', fontSize: 14, color: active ? '#fff' : c.ink }}>
      {label}
    </Text>
    {menu && <Glyph name="chevronDown" size={15} color={active ? '#fff' : c.muted} />}
  </Pressable>;
}

/** A row in a bottom sheet: one choice, with a check when selected. */
export function Option({ label, selected, onPress, multiple = false }: {
  label: string; selected: boolean; onPress: () => void; multiple?: boolean;
}) {
  return <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={label}
    accessibilityState={multiple ? { checked: selected } : { selected }} onPress={onPress} style={{
      minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14,
      borderRadius: 14, backgroundColor: selected ? c.softOrange : 'transparent',
    }}>
    <Text style={[styles.text, { flex: 1, color: c.ink, fontFamily: selected ? 'Onest_600SemiBold' : 'Onest_400Regular' }]}>
      {label}
    </Text>
    <View style={{
      width: 22, height: 22, borderRadius: multiple ? 6 : 11, borderWidth: selected ? 0 : 1.5,
      borderColor: c.border, backgroundColor: selected ? c.brand : 'transparent',
      alignItems: 'center', justifyContent: 'center',
    }}>{selected && <Glyph name="check" size={15} color="#fff" />}</View>
  </Pressable>;
}

/** Bottom sheet on top of the screen; closes on the backdrop, the close button or the back gesture. */
export function Sheet({ title, body, onClose, children, footer }: {
  title: string; body?: string; onClose: () => void; children?: ReactNode; footer?: ReactNode;
}) {
  const s = useFeatureStrings(strings);
  const insets = useSafeAreaInsets();
  return <Modal transparent animationType="slide" visible onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#2a1a1266' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={onClose}
        style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal style={{
        backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10,
        paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
        paddingBottom: Math.max(insets.bottom, 20), maxHeight: '86%', gap: 14,
      }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.border }} />
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={onClose} style={{
            width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
            backgroundColor: c.background,
          }}><Glyph name="close" size={18} color={c.ink} /></Pressable>
        </View>
        {!!body && <Text style={[styles.text, { lineHeight: 21 }]}>{body}</Text>}
        {children && <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 4 }}>
          {children}
        </ScrollView>}
        {footer}
      </View>
    </View>
  </Modal>;
}

/** Loading (spinner) or error (message + retry) for a whole screen. */
export function ReadState({ error, retry }: { error: boolean; retry: () => void }) {
  const { t } = useApp();
  return <View style={[styles.screen, { justifyContent: 'center', alignItems: 'center' }]}>
    {error ? <Card style={{ alignSelf: 'stretch' }}>
      <Text accessibilityRole="alert" style={styles.bold}>{t('error')}</Text>
      <Action label={t('retry')} onPress={retry} />
    </Card> : <ActivityIndicator accessibilityLabel={t('loading')} color={c.brand} size="large" />}
  </View>;
}

/** An empty list: a title, a calm sentence and one action. */
export function Empty({ title, body, action, onPress, icon = 'briefcase' }: {
  title: string; body: string; action: string; onPress: () => void; icon?: 'briefcase' | 'bookmark' | 'clipboard';
}) {
  return <Card style={{ alignItems: 'center', paddingVertical: 28, borderStyle: 'dashed' }}>
    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.softOrange,
      alignItems: 'center', justifyContent: 'center' }}>
      <Glyph name={icon} size={26} color={c.brand} />
    </View>
    <Text style={[styles.title, { textAlign: 'center' }]}>{title}</Text>
    <Text style={[styles.text, { textAlign: 'center', lineHeight: 21 }]}>{body}</Text>
    <Action secondary label={action} onPress={onPress} />
  </Card>;
}

export function ListingSkeleton() {
  const { t } = useApp();
  return <View accessible accessibilityLabel={t('loading')} style={{ gap: 12 }}>
    {[0, 1, 2, 3].map(key => <Card key={key}>
      <View style={styles.row}>
        <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.cream }} />
        <View style={{ flex: 1, gap: 9 }}>
          <View style={{ width: '78%', height: 15, borderRadius: 6, backgroundColor: c.border }} />
          <View style={{ width: '42%', height: 12, borderRadius: 6, backgroundColor: c.cream }} />
          <View style={{ width: '60%', height: 12, borderRadius: 6, backgroundColor: c.cream }} />
        </View>
      </View>
    </Card>)}
  </View>;
}

/** One listing on the board: logo, title, company, place · workplace · pay, posted, new, match. */
export function ListingRow({ listing, match, onPress }: {
  listing: ListingCard; match: number | null; onPress: () => void;
}) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const meta = listingMeta(listing, s, language);
  const posted = postedLabel(s, daysAgo(listing.created_at));
  const fresh = isFresh(listing.created_at);
  const label = [listing.title, listing.company, meta, posted, fresh ? s.isNew : '',
    match ? s.matchBadge(match) : ''].filter(Boolean).join(', ');
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Logo name={listing.company} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.bold, { fontSize: 16, lineHeight: 21 }]}>{listing.title}</Text>
          <Text style={[styles.text, { fontSize: 14 }]}>{listing.company}</Text>
          <Text style={styles.muted}>{meta}</Text>
        </View>
        <View style={{ paddingTop: 2 }}><Glyph name="chevron" size={18} color={c.muted} /></View>
      </View>
      <View style={[ui.wrap, { justifyContent: 'space-between' }]}>
        <View style={[styles.row, { gap: 6 }]}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.brand }} />
          <Text style={[ui.small, { color: c.brand }]}>{posted}</Text>
          {fresh && <Text style={[ui.small, { color: c.brand }]}>· {s.isNew}</Text>}
        </View>
        {match !== null && match > 0 && <MatchPill pct={match} />}
      </View>
    </Card>
  </Pressable>;
}
