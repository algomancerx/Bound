import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../utils/theme';

export type AttendanceTier = 'safe' | 'warning' | 'danger' | 'neutral';

export interface ProgressBarProps {
  /** Visual variant: 'default' (single bar) or 'split-goal' (Goal Pill + Bonus Capsule) */
  variant?: 'default' | 'split-goal';
  /** Current progress value (e.g. 0 to 100 percentage) */
  value: number;
  /** Maximum possible value (defaults to 100) */
  max?: number;
  /** Explicit attendance tier for color presets */
  tier?: AttendanceTier;
  /** Whether the subject/app is in zero-attendance state (no classes held) */
  isZeroState?: boolean;
  /** Target cutoff percentage to automatically derive tier if tier is not explicitly given */
  target?: number;
  /** Whether to render a vertical target cutoff notch indicator */
  showNotch?: boolean;
  /** Custom percentage position for the notch (defaults to target) */
  notchValue?: number;
  /** Height of the progress bar in pixels (defaults to 10) */
  height?: number;
  /** Custom fill color (overrides automatic tier preset) */
  fillColor?: string;
  /** Custom track background color (overrides automatic tier preset) */
  trackColor?: string;
  /** Animation duration in milliseconds (defaults to 280) */
  duration?: number;
  /** Optional delay before starting animation (useful for staggered lists) */
  delay?: number;
  /** Optional container style */
  style?: StyleProp<ViewStyle>;
  /** Optional Tailwind className */
  className?: string;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const SEAM_GAP = 3;

const SplitGoalProgressBar: React.FC<ProgressBarProps> = ({
  value,
  isZeroState = false,
  target = 75,
  height = 4,
  fillColor,
  duration = 280,
  delay = 0,
  style,
  className = '',
}) => {
  const { colors, radii, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const [totalWidth, setTotalWidth] = useState(0);

  const safeTarget = Number.isFinite(target) ? Math.min(100, Math.max(0, target)) : 75;
  const safeValue =
    isZeroState || !Number.isFinite(value) ? 0 : Math.min(100, Math.max(0, value));

  const isSinglePill = safeTarget <= 0 || safeTarget >= 100;
  const goalRatio = isZeroState
    ? 0
    : safeTarget <= 0
    ? safeValue > 0
      ? 1
      : 0
    : Math.min(1, safeValue / safeTarget);
  const bonusRatio =
    isZeroState || isSinglePill || safeValue <= safeTarget
      ? 0
      : Math.min(1, (safeValue - safeTarget) / (100 - safeTarget));

  const goalProgress = useSharedValue(shouldReduceMotion ? goalRatio : 0);
  const bonusProgress = useSharedValue(shouldReduceMotion ? bonusRatio : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      goalProgress.set(goalRatio);
      bonusProgress.set(bonusRatio);
      return;
    }
    goalProgress.set(
      withDelay(delay, withTiming(goalRatio, { duration, easing: EASE_OUT }))
    );
    bonusProgress.set(
      withDelay(delay, withTiming(bonusRatio, { duration, easing: EASE_OUT }))
    );
  }, [goalRatio, bonusRatio, duration, delay, shouldReduceMotion, goalProgress, bonusProgress]);

  const goalWidth = isSinglePill
    ? totalWidth
    : Math.max(0, (totalWidth * safeTarget) / 100 - SEAM_GAP / 2);
  const bonusWidth = isSinglePill
    ? 0
    : Math.max(0, totalWidth - goalWidth - SEAM_GAP);

  const goalFillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - goalProgress.get()) * goalWidth }],
  }));

  const bonusFillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - bonusProgress.get()) * bonusWidth }],
  }));

  const activeColor = fillColor || colors.statusSafe;
  const goalTrackOpacity = isDark ? 0.18 : 0.14;
  const bonusTrackOpacity = isDark ? 0.09 : 0.07;

  if (isZeroState) {
    return (
      <View
        style={[
          {
            height,
            borderRadius: radii.pill,
            backgroundColor: colors.actionBg,
          },
          style,
        ]}
        className={`w-full ${className}`}
      />
    );
  }

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - totalWidth) > 0.5) {
          setTotalWidth(w);
        }
      }}
      style={[{ height, flexDirection: 'row', alignItems: 'center' }, style]}
      className={`w-full ${className}`}
    >
      {/* Goal Pill (0% -> target%) */}
      <View
        style={{
          width: totalWidth > 0 ? goalWidth : isSinglePill ? '100%' : `${safeTarget}%`,
          height,
          borderRadius: radii.pill,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: activeColor, opacity: goalTrackOpacity },
          ]}
        />
        {totalWidth > 0 && goalWidth > 0 && (
          <Animated.View
            style={[
              {
                width: goalWidth,
                height,
                borderRadius: radii.pill,
                backgroundColor: activeColor,
              },
              goalFillStyle,
            ]}
          />
        )}
      </View>

      {/* Seam Gap + Quiet Bonus Capsule (target% -> 100%) */}
      {!isSinglePill && (
        <View
          style={{
            flex: 1,
            marginStart: SEAM_GAP,
            height,
            borderRadius: radii.pill,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: activeColor, opacity: bonusTrackOpacity },
            ]}
          />
          {totalWidth > 0 && bonusWidth > 0 && (
            <Animated.View
              style={[
                {
                  width: bonusWidth,
                  height,
                  borderRadius: radii.pill,
                  backgroundColor: activeColor,
                  opacity: 0.85,
                },
                bonusFillStyle,
              ]}
            />
          )}
        </View>
      )}
    </View>
  );
};

/**
 * UI-thread Progress Bar component.
 * Renders the fill immediately on frame 0 without waiting for onLayout,
 * animating width on an absolutely positioned childless layer so siblings never reflow.
 */
export const ProgressBar: React.FC<ProgressBarProps> = (props) => {
  if (props.variant === 'split-goal') {
    return <SplitGoalProgressBar {...props} />;
  }

  const {
    value,
    max = 100,
    tier: propTier,
    isZeroState = false,
    target = 75,
    showNotch = false,
    notchValue,
    height = 10,
    fillColor,
    trackColor,
    duration = 280,
    delay = 0,
    style,
    className = '',
  } = props;
  const { isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;

  // Automatically derive tier if not explicitly specified
  const derivedTier: AttendanceTier = useMemo(() => {
    if (propTier) return propTier;
    if (isZeroState) return 'neutral';
    if (value < target) return 'danger';
    if (value < target + 3) return 'warning';
    return 'safe';
  }, [propTier, isZeroState, value, target]);

  // Color presets matching Bound's chromatic design tokens
  const defaultColors = useMemo(() => {
    switch (derivedTier) {
      case 'neutral':
        return {
          fill: isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(0, 0, 0, 0.15)',
          track: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
        };
      case 'danger':
        return {
          fill: isDark ? '#FF6B72' : '#D1323A',
          track: isDark ? '#3D121B' : '#FECDD3',
        };
      case 'warning':
        return {
          fill: isDark ? '#FFB020' : '#B26A00',
          track: isDark ? '#3D270E' : '#FDE68A',
        };
      case 'safe':
      default:
        return {
          fill: isDark ? '#3DDC84' : '#0D8A33',
          track: isDark ? '#143D27' : '#C8EED9',
        };
    }
  }, [derivedTier, isDark]);

  const activeFillColor = fillColor || defaultColors.fill;
  const activeTrackColor = trackColor || defaultColors.track;

  // Clamp target percentage between 0 and 100
  const safeMax = max > 0 ? max : 100;
  const safeValue = isZeroState ? 0 : Math.min(safeMax, Math.max(0, value));
  const targetPercent = (safeValue / safeMax) * 100;

  // Initialized directly to targetPercent so frame 0 renders immediately with zero onLayout delay
  const animProgress = useSharedValue(targetPercent);

  useEffect(() => {
    if (shouldReduceMotion || duration <= 0) {
      animProgress.set(targetPercent);
      return;
    }
    const timing = withTiming(targetPercent, { duration, easing: EASE_OUT });
    animProgress.set(delay > 0 ? withDelay(delay, timing) : timing);
  }, [targetPercent, duration, delay, shouldReduceMotion]);

  const fillAnimStyle = useAnimatedStyle(() => ({
    width: `${animProgress.get()}%`,
  }));

  const notchPos = Math.min(100, Math.max(0, notchValue ?? target));

  return (
    <View
      style={[
        {
          height,
          backgroundColor: activeTrackColor,
          borderRadius: 999,
          overflow: 'hidden',
          position: 'relative',
        },
        style,
      ]}
      className={`w-full ${className}`}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            backgroundColor: activeFillColor,
            borderRadius: 999,
          },
          fillAnimStyle,
        ]}
      />

      {/* Optional Target Cutoff Notch */}
      {showNotch && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${notchPos}%`,
            width: 2.5,
            height: height + 8,
            borderRadius: 1.5,
            backgroundColor: isDark ? '#FFFFFF' : '#111114',
            top: -4,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.3,
            shadowRadius: 2,
            elevation: 2,
          }}
        />
      )}
    </View>
  );
};

export default ProgressBar;
