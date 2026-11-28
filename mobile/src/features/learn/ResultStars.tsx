import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { theme } from '@/theme';
import { QuizIcon } from '../quiz/icons';

export function ResultStars({ count, label, motion }: { count: number; label: string; motion: boolean | null }) {
  const [stars] = useState(() => Array.from({ length: count }, () => new Animated.Value(0)));
  useEffect(() => {
    if (motion === null) return;
    if (!motion) {
      stars.forEach(star => star.setValue(1));
      return;
    }
    const reveal = Animated.sequence(stars.map(star => Animated.timing(star, {
      toValue: 1, duration: 180, isInteraction: false, useNativeDriver: Platform.OS !== 'web',
    })));
    reveal.start();
    return () => reveal.stop();
  }, [motion, stars]);

  return <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite" style={reward.stars}>
    {stars.map((star, i) => <Animated.View key={i} style={{
      opacity: motion === false ? 1 : star,
      transform: [{ scale: motion === true ? star.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) : 1 }],
    }}>
      <QuizIcon name="star" size={28} color={theme.goldInk} filled />
    </Animated.View>)}
  </View>;
}

const reward = StyleSheet.create({
  stars: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12,
    paddingVertical: 6, borderRadius: 18, backgroundColor: theme.goldSoft },
});
