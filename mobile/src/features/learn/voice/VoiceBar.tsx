import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { strings } from './strings';
import { useLessonVoice, type VoiceLesson, type VoiceQuestion } from './useLessonVoice';

const icons = {
  play: 'M8 5.5 V18.5 L18.5 12 Z',
  pause: 'M9 6 V18 M15 6 V18',
  stop: 'M7 7 H17 V17 H7 Z',
};

function VoiceButton({ label, icon, disabled = false, onPress }: {
  label: string; icon: keyof typeof icons; disabled?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [
      local.button, (disabled || pressed) && local.dimmed,
    ]}>
    <Svg accessible={false} width={18} height={18} viewBox="0 0 24 24">
      <Path d={icons[icon]} fill="none" stroke={theme.brand} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
    <Text style={local.label}>{label}</Text>
  </Pressable>;
}

export function VoiceBar({ lesson, question, questionIndex = 0 }: {
  lesson: VoiceLesson; question?: VoiceQuestion; questionIndex?: number;
}) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const voice = useLessonVoice(lesson, question, questionIndex, language);
  const playing = voice.status === 'speaking';
  const paused = voice.status === 'paused';
  const listen = question ? s.readQuestion : voice.hasResume ? s.resumeSaved : s.listen;
  const label = playing ? s.pause : paused ? s.resume : listen;
  const bulgarianNotice = voice.fallback === 'en' ? s.englishFallback
    : voice.fallback === 'other' ? s.availableVoiceFallback : s.noBulgarian;
  const notice = voice.unavailable ? s.noSpeech
    : voice.missing === 'bg' ? bulgarianNotice : voice.missing === 'en' ? s.noEnglish : '';
  const status = voice.status === 'speaking' ? (voice.heading ? s.reading(voice.heading) : question ? s.readingQuestion : s.readingLesson)
    : voice.status === 'idle' ? '' : voice.status === 'failed' ? s.speechError : s[voice.status];

  const announcement = status || notice;
  useEffect(() => {
    if (announcement && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(announcement, { queue: true });
    }
  }, [announcement]);

  return <View style={local.bar}>
    <View style={local.buttons}>
      <VoiceButton label={label} icon={playing ? 'pause' : 'play'} disabled={!playing && !voice.canPlay}
        onPress={playing ? voice.pause : voice.play} />
      {(playing || paused) && <VoiceButton label={s.stop} icon="stop" onPress={voice.stop} />}
    </View>
    <View accessibilityLiveRegion="polite">
      {!!notice && <Text style={styles.muted}>{notice}</Text>}
      {!!status && <Text style={styles.muted}>{status}</Text>}
    </View>
  </View>;
}

const local = StyleSheet.create({
  bar: {
    marginHorizontal: 20, marginBottom: 6, paddingHorizontal: 8, gap: 4,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44,
    maxWidth: '100%', paddingHorizontal: 8,
  },
  label: { ...styles.bold, color: theme.brand, flexShrink: 1 },
  dimmed: { opacity: 0.55 },
});
