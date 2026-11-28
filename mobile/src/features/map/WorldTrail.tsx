import { Fragment, memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MapBackdrop } from '@/components/art/MapBackdrop';
import type { Theme } from '@/lib/career';
import { theme } from '@/theme';
import type { LearnWorld } from './learn-map';
import type { LearnMapStrings } from './learn-strings';
import { layoutTrail, roadPaint, TRAIL_LEAD } from './layout';
import type { World } from './model';
import { LearnStopDetails, LessonDetails, MilestoneDetails } from './StopDetails';
import { TrailStop } from './TrailStop';
import type { MapStrings } from './strings';

const Road = memo(function Road({ solid, dashed, width, height }: {
  solid: string; dashed: string; width: number; height: number;
}) {
  return <Svg width={width} height={height} accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
    {!!solid && <Path d={solid} fill="none" stroke={theme.card} strokeWidth="9" strokeLinecap="round" />}
    {!!solid && <Path d={solid} fill="none" stroke={theme.copper} strokeWidth="4.5" strokeLinecap="round" />}
    {!!dashed && <Path d={dashed} fill="none" stroke={theme.trail} strokeOpacity="0.76"
      strokeWidth="3" strokeDasharray="4 8" strokeLinecap="round" />}
  </Svg>;
});

export const WorldTrail = memo(function WorldTrail({ world, worldIndex, width, row, currentIndex, solidCount,
  finalWorld, tailSpace, selected, motion, career, s, learnS, onSelect, onClose, onOffset, onDetails, mounted = true }: {
  world: World | LearnWorld; worldIndex: number; width: number; row: number; currentIndex: number; solidCount: number;
  finalWorld: boolean; tailSpace: number; selected: number; motion: boolean; career: Theme; s: MapStrings;
  learnS: LearnMapStrings;
  mounted?: boolean;
  onSelect: (stepId: string, index: number) => void; onClose: () => void;
  onOffset: (id: string, y: number, height: number) => void;
  onDetails: (id: string, localTop: number, height: number) => void;
}) {
  const [measured, setMeasured] = useState({ index: -1, height: 0 });
  const gap = selected >= 0 && measured.index === selected ? measured.height : 0;
  const count = world.lessons.length;
  const trail = useMemo(() => layoutTrail(width, worldIndex, row, selected, gap, count),
    [width, worldIndex, row, selected, gap, count]);
  const paint = useMemo(() => roadPaint(trail, solidCount, finalWorld), [trail, solidCount, finalWorld]);

  function measureDetails(height: number) {
    setMeasured(previous => previous.index === selected && previous.height === height ? previous : { index: selected, height });
    onDetails(world.step.id, TRAIL_LEAD + row * (selected + 1), height);
  }

  // Reserve the full trail height so sticky banners and callouts use the same positions offscreen.
  return <View style={[worldStyle, { paddingBottom: 16 + tailSpace },
    !mounted && { minHeight: trail.height + tailSpace }]}
    onLayout={({ nativeEvent: { layout } }) => onOffset(world.step.id, layout.y, layout.height)}>
    {!!width && mounted && <>
      <MapBackdrop theme={career} width={width} height={trail.height + tailSpace} worldIndex={worldIndex} />
      <Road {...paint} width={width} height={trail.height} />
      <Pressable accessible={false} focusable={false} accessibilityRole="button" accessibilityLabel={s.closeDetails}
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill} onPress={onClose} />
      {trail.points.map(({ x }, index) => <Fragment key={index}>
        <TrailStop stepId={world.step.id} stepTitle={world.step.title} stepDone={world.step.done}
          lesson={world.lessons[index]} milestone={index === count && 'milestone' in world ? world.milestone : undefined}
          index={index} count={count} active={currentIndex === index}
          selected={selected === index} x={x} width={width} height={row} career={career} s={s}
          learnS={learnS} motion={motion} onSelect={onSelect} />
        {'milestone' in world ? selected === index && <LearnStopDetails world={world} index={index} s={s}
          learnS={learnS} x={x} motion={motion} onClose={onClose} onMeasure={measureDetails} />
          : index === count
          ? <MilestoneDetails world={world} expanded={selected === index} s={s} x={x} motion={motion}
              onClose={onClose} onMeasure={measureDetails} />
          : selected === index && <LessonDetails world={world} index={index} s={s} x={x} motion={motion}
              onClose={onClose} onMeasure={measureDetails} />}
      </Fragment>)}
    </>}
  </View>;
});

const worldStyle = { paddingTop: TRAIL_LEAD, overflow: 'hidden' } as const;
