import Svg, { Circle } from 'react-native-svg';
import { theme } from '@/theme';
import { View, Text } from 'react-native';
export function GoalRing({ xp }: { xp: number }) {
  const circumference = 2 * Math.PI * 36;
  return <View accessibilityLabel={`${xp}/60 XP`} style={{ width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={88} height={88} style={{ position: 'absolute' }}><Circle cx={44} cy={44} r={36} stroke={theme.softOrange} strokeWidth={8} fill="none" /><Circle cx={44} cy={44} r={36} stroke={theme.orange} strokeWidth={8} fill="none" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - Math.min(xp / 60, 1))} rotation={-90} origin="44, 44" /></Svg>
    <Text>{xp}/60</Text>
  </View>;
}
