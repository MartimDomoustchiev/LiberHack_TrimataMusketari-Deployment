import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useMapMotion() {
  const [motion, setMotion] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const change = (reduce: boolean) => { if (active) setMotion(!reduce); };
    void AccessibilityInfo.isReduceMotionEnabled().then(change).catch(() => change(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', change);
    return () => { active = false; subscription.remove(); };
  }, []);
  return motion;
}
