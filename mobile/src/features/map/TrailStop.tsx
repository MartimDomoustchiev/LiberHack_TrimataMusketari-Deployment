import { memo, useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Mascot, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { Medallion } from '@/components/Medallion';
import { QuizIcon } from '@/features/quiz/icons';
import type { Theme } from '@/lib/career';
import { theme } from '@/theme';
import type { LearnMapLesson, LearnMilestone } from './learn-map';
import type { LearnMapStrings } from './learn-strings';
import { stopLayout } from './layout';
import { milestoneIcon, type MapLesson } from './model';
import type { MapStrings } from './strings';

export function Stars({ count }: { count: number }) {
  return <View style={ui.stars}>{Array.from({ length: count }, (_, i) =>
    <QuizIcon key={i} name="star" size={13} color={theme.goldInk} filled />)}</View>;
}

function Pulse({ motion }: { motion: boolean }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion) return;
    const timing = (toValue: number) => Animated.timing(value, {
      toValue, duration: 1400, useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([timing(1), timing(0)]));
    loop.start();
    return () => { loop.stop(); value.setValue(0); };
  }, [motion, value]);
  return <Animated.View pointerEvents="none" style={[ui.pulse, {
    opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.58, 0.22] }),
    transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
  }]} />;
}

export const TrailStop = memo(function TrailStop({ lesson, milestone, index, count, stepId, stepTitle, stepDone, active, selected,
  x, width, height, career, s, learnS, motion, onSelect }: {
  lesson?: MapLesson | LearnMapLesson; milestone?: LearnMilestone; index: number; count: number;
  stepId: string; stepTitle: string; stepDone: boolean; active: boolean;
  selected: boolean; x: number; width: number; height: number; career: Theme; s: MapStrings; motion: boolean;
  learnS: LearnMapStrings;
  onSelect: (stepId: string, index: number) => void;
}) {
  const done = lesson?.state === 'done';
  const open = lesson?.state === 'open';
  const soon = lesson?.state === 'soon';
  const learnLesson = lesson && 'title' in lesson ? lesson : undefined;
  const milestoneDone = milestone?.state === 'passed' || milestone?.state === 'done';
  const { size, center, hitWidth, captionWidth, captionLeft } = stopLayout(width, x, height, index === count, active);
  const focus = learnLesson?.title ?? (lesson ? s.focuses[index]
    : milestone?.kind === 'interview' ? learnS.interview
    : milestone ? milestoneDone ? learnS.stepComplete : learnS.stepMilestone : s.milestone);
  const badge = learnLesson ? learnLesson.read ? learnS.continue : learnS.start : lesson ? s.begin : s.openMilestone;
  const milestoneState = milestone?.kind === 'interview'
    ? milestoneDone ? learnS.interviewPassed : milestone.state === 'ready' ? learnS.interviewReady : learnS.interviewLocked
    : milestoneDone ? '' : s.state.locked;
  const label = lesson
    ? [s.lesson(lesson.number), focus, s.state[lesson.state], done && s.starsLabel(lesson.stars)].filter(Boolean).join(', ')
    : milestone ? [focus, stepTitle, milestoneState].filter(Boolean).join('. ') : `${s.milestone}. ${stepTitle}`;
  const warm = done || active;
  const captionColor = milestoneDone ? theme.goldInk : warm || open || milestone?.state === 'ready' ? theme.ink : theme.text;
  const metal = (milestone ? milestoneDone : stepDone) ? 'gold' : 'silver';
  return <View pointerEvents="box-none" style={{ height, justifyContent: 'center' }}>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[ui.caption, { left: captionLeft, width: captionWidth, top: 16, bottom: 0 }]}>
      {active && <Mascot theme={career} size={Math.min(70, captionWidth)} standing />}
      {!active && lesson && <Text style={ui.captionNo}>{soon ? s.state.soon : s.lesson(lesson.number)}</Text>}
      <Text numberOfLines={learnLesson ? active ? 2 : 3 : undefined}
        style={[styles.bold, ui.captionText, { color: captionColor }]}>{focus}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: selected }}
      onPress={() => onSelect(stepId, index)} style={({ pressed }) => [ui.hit, {
        left: x - hitWidth / 2, width: hitWidth, top: active ? 0 : center - size / 2,
        height: active ? center + size / 2 : size, transform: [{ scale: pressed && motion ? 0.96 : 1 }],
      }]}>
      <View style={[ui.disc, { width: size, height: size }]}>
        {active && <Pulse motion={motion} />}
        {lesson ? <LinearGradient
          colors={done ? [theme.copper, theme.ember] : active ? [theme.brand, theme.violet]
            : open ? [theme.card, theme.lavender] : [theme.cream, theme.softOrange]}
          style={[ui.coin, { borderColor: warm && selected ? theme.card
            : done ? theme.ember : active || open ? theme.brand : theme.silver,
            borderBottomColor: done ? theme.ember : active || open ? theme.violet : theme.silver }]}>
          <View style={[ui.coinFace, { borderColor: warm ? theme.card : selected ? open ? theme.brand : theme.ember : theme.border }]}>
            {warm || open ? <QuizIcon name={done ? 'check' : 'play'} size={active ? 30 : 25}
              color={warm ? theme.card : theme.brand} filled={!done} strokeWidth={done ? 3 : 1.6} />
              : <Ionicons name={soon ? 'clock' : 'lock-closed'} size={23} color={theme.muted} />}
          </View>
        </LinearGradient> : <Medallion size={size} metal={metal}
          icon={milestoneDone ? 'checkmark' : milestone?.kind === 'interview' ? 'people' : milestoneIcon(stepTitle)} />}
      </View>
      {active && <View style={[ui.bubbleAnchor, { bottom: size + 4 }]}>
        <View style={ui.bubble}><Text style={ui.bubbleText}>{badge}</Text></View><View style={ui.pointer} />
      </View>}
      {done && <View style={[ui.starAnchor, { top: size - 3 }]}><Stars count={lesson.stars} /></View>}
    </Pressable>
  </View>;
});

const ui = StyleSheet.create({
  hit: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  disc: { position: 'absolute', bottom: 0, alignItems: 'center', justifyContent: 'center' },
  coin: { width: '100%', height: '100%', borderRadius: 64, overflow: 'hidden', borderWidth: 1, borderBottomWidth: 4,
    padding: 5, alignItems: 'center', justifyContent: 'center' },
  coinFace: { width: '100%', height: '100%', borderWidth: 1, borderRadius: 64,
    alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: '116%', height: '116%', borderWidth: 2,
    borderRadius: 64, borderColor: theme.brand, backgroundColor: theme.lavender },
  bubbleAnchor: { position: 'absolute', alignItems: 'center', width: '100%' },
  bubble: { backgroundColor: theme.softOrange, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 12 },
  bubbleText: { color: theme.ink, fontFamily: 'Onest_700Bold', fontSize: 13 },
  pointer: { width: 8, height: 8, marginTop: -4, backgroundColor: theme.softOrange, transform: [{ rotate: '45deg' }] },
  starAnchor: { position: 'absolute', alignItems: 'center' },
  stars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
    paddingVertical: 2, borderRadius: 10, backgroundColor: theme.goldSoft },
  caption: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 2 },
  captionNo: { ...styles.muted, color: theme.text, fontSize: 12, textAlign: 'center' },
  captionText: { fontSize: 14, textAlign: 'center' },
});
