import { Pressable, Text, View } from 'react-native';
import { styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { GOLD, GOLD_INK, GOLD_SOFT, QuizIcon, type QuizIconName } from './icons';
import { type LessonState } from './model';
import { type QuizStrings, strings } from './strings';

type Look = { icon: QuizIconName; circle: string; background: string; border: string; label: string; sub: string };

function look(state: LessonState): Look {
  switch (state) {
    case 'perfect':
      return { icon: 'star', circle: GOLD, background: GOLD_SOFT, border: GOLD, label: theme.ink, sub: GOLD_INK };
    case 'done':
      return {
        icon: 'check', circle: theme.success, background: theme.successBg, border: '#b9dcc7',
        label: theme.ink, sub: theme.success,
      };
    case 'open':
      return {
        icon: 'play', circle: theme.brand, background: theme.softOrange, border: '#f3c9a6',
        label: theme.ink, sub: theme.brand,
      };
    default:
      return {
        icon: 'lock', circle: theme.border, background: theme.background, border: theme.border,
        label: theme.muted, sub: theme.muted,
      };
  }
}

function LessonButton({ lessonNo, state, hint, s, onPress }: {
  lessonNo: number; state: LessonState; hint?: string; s: QuizStrings; onPress: () => void;
}) {
  const colors = look(state);
  const locked = state === 'locked';
  const label = `${s.lesson(lessonNo)}, ${s.lessonState[state]}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={locked ? hint : undefined} accessibilityState={{ disabled: locked }} disabled={locked}
    onPress={onPress}
    style={({ pressed }) => ({
      flexBasis: '30%', flexGrow: 1, minHeight: 92, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10,
      paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
      backgroundColor: colors.background, opacity: pressed ? 0.8 : 1,
      transform: [{ scale: pressed ? 0.97 : 1 }],
    })}>
    <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.circle }}>
      <QuizIcon name={colors.icon} size={17} color={locked ? theme.muted : '#fff'}
        filled={colors.icon === 'star' || colors.icon === 'play'}
        strokeWidth={colors.icon === 'check' ? 2.6 : 1.8} />
    </View>
    <Text style={{ ...styles.bold, fontSize: 14, color: colors.label, textAlign: 'center' }}>
      {s.lesson(lessonNo)}
    </Text>
    <Text style={{ ...styles.muted, fontSize: 12, color: colors.sub, fontFamily: 'Onest_600SemiBold',
      textAlign: 'center' }}>{s.lessonState[state]}</Text>
  </Pressable>;
}

/**
 * "Lessons" in a step's sheet on the Map: three lesson buttons (locked / open / completed / perfect),
 * or "Soon" while the quiz isn't set up on the database yet (`lessons` is null).
 */
export function MapLessons({ lessons, stepLocked, onOpen }: {
  lessons: LessonState[] | null; stepLocked: boolean; onOpen: (lessonNo: number) => void;
}) {
  const s = useFeatureStrings(strings);
  return <View style={{ gap: 10 }}>
    <View style={{ ...styles.row, justifyContent: 'space-between' }}>
      <Text accessibilityRole="header" style={styles.title}>{s.lessons}</Text>
      {!lessons && <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
        backgroundColor: theme.lavender }}>
        <Text style={{ ...styles.bold, fontSize: 13, color: theme.violet }}>{s.soon}</Text>
      </View>}
    </View>
    <Text style={styles.muted}>{!lessons ? s.soonBody : stepLocked ? s.lessonsLockedStep : s.lessonsHint}</Text>
    {lessons && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {lessons.map((state, index) => <LessonButton key={index} lessonNo={index + 1} state={state} s={s}
        hint={stepLocked ? s.lessonsLockedStep : s.lessonLockedHint(index)} onPress={() => onOpen(index + 1)} />)}
    </View>}
  </View>;
}

/** Tiny "2/3" under an unlocked step on the Map. */
export function NodeLessonCount({ done, total }: { done: number; total: number }) {
  const complete = done >= total;
  return <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, borderWidth: 1,
    borderColor: complete ? '#b9dcc7' : theme.border, backgroundColor: complete ? theme.successBg : theme.card }}>
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 11, lineHeight: 15,
      color: complete ? theme.success : theme.muted }}>{done}/{total}</Text>
  </View>;
}
