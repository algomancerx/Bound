import React, { useState, useEffect, useCallback, useId, useMemo } from 'react';
import {
  View,
  Text,
  Platform,
  StyleSheet,
  TouchableOpacity,
  LayoutChangeEvent,
  I18nManager,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolateColor,
  FadeIn,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Stop, Rect, Line } from 'react-native-svg';
import { NumberFlow } from 'number-flow-react-native';
import { PooledStats } from '../types';
import { useTheme } from '../utils/theme';
import { Haptics } from '../utils/haptics';
import { ArrowRightIcon } from './icons';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const HORIZON_SPRING = { damping: 20, stiffness: 180, mass: 0.7 };

interface HorizonMeterLayerProps {
  cardWidth: number;
  cardHeight: number;
  upperHeight: number;
  isZeroState: boolean;
  showLeadingEdge: boolean;
  statusToken: string;
  isDark: boolean;
  isRTL: boolean;
  targetPct: number;
  globalTarget: number;
  textMutedColor: string;
  textSecondaryColor: string;
  fillAnimStyle: ReturnType<typeof useAnimatedStyle>;
  onLayout: (e: LayoutChangeEvent) => void;
}

const HorizonMeterLayer = React.memo<HorizonMeterLayerProps>(
  ({
    cardWidth,
    cardHeight,
    upperHeight,
    isZeroState,
    showLeadingEdge,
    statusToken,
    isDark,
    isRTL,
    targetPct,
    globalTarget,
    textMutedColor,
    textSecondaryColor,
    fillAnimStyle,
    onLayout,
  }) => {
    const rawId = useId();
    const gradSuffix = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
    const fillGradId = `horizonFillGrad-${gradSuffix}`;
    const edgeGradId = `horizonEdgeGrad-${gradSuffix}`;

    const visualTargetPct = Math.min(98, Math.max(2, targetPct));
    const flipLabelToLeft = visualTargetPct >= 15;
    const cutoffOffsetPx = (cardWidth * visualTargetPct) / 100;
    const hairlineHeight =
      upperHeight > 0
        ? Math.max(0, 20 + upperHeight - 10)
        : Math.max(0, cardHeight - 30);

    const labelSideStyle = isRTL
      ? flipLabelToLeft
        ? { left: 5 }
        : { right: 5 }
      : flipLabelToLeft
      ? { right: 5 }
      : { left: 5 };

    return (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={onLayout}
        style={[StyleSheet.absoluteFill, { zIndex: 0 }]}
      >
        {/* Faint danger surface tint when held > 0 but attendance <= 36% */}
        {!isZeroState && cardWidth > 0 && cardHeight > 0 && !showLeadingEdge && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: cardWidth,
              height: cardHeight,
              backgroundColor: statusToken,
              opacity: isDark ? 0.06 : 0.04,
            }}
          />
        )}

        {/* Liquid Horizontal Fill Layer (GPU-driven translateX) */}
        {!isZeroState && cardWidth > 0 && cardHeight > 0 && (
          <Animated.View
            style={[
              {
                position: 'absolute',
                top: 0,
                left: 0,
                width: cardWidth,
                height: cardHeight,
              },
              fillAnimStyle,
            ]}
          >
            <Svg width={cardWidth} height={cardHeight}>
              <Defs>
                <LinearGradient
                  id={fillGradId}
                  x1={isRTL ? '1' : '0'}
                  y1="0"
                  x2={isRTL ? '0' : '1'}
                  y2="0"
                >
                  <Stop
                    offset="0"
                    stopColor={statusToken}
                    stopOpacity={isDark ? 0.05 : 0.03}
                  />
                  <Stop
                    offset="0.6"
                    stopColor={statusToken}
                    stopOpacity={isDark ? 0.14 : 0.11}
                  />
                  <Stop
                    offset="1"
                    stopColor={statusToken}
                    stopOpacity={isDark ? 0.28 : 0.22}
                  />
                </LinearGradient>
                <LinearGradient id={edgeGradId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={statusToken} stopOpacity={0} />
                  <Stop offset="0.2" stopColor={statusToken} stopOpacity={0.5} />
                  <Stop offset="0.8" stopColor={statusToken} stopOpacity={0.5} />
                  <Stop offset="1" stopColor={statusToken} stopOpacity={0} />
                </LinearGradient>
              </Defs>

              <Rect
                x={0}
                y={0}
                width={cardWidth}
                height={cardHeight}
                fill={`url(#${fillGradId})`}
              />

              {showLeadingEdge && (
                <Rect
                  x={isRTL ? 0 : cardWidth - 1.5}
                  y={0}
                  width={1.5}
                  height={cardHeight}
                  fill={`url(#${edgeGradId})`}
                />
              )}
            </Svg>
          </Animated.View>
        )}

        {/* Quiet Target Cutoff Hairline */}
        {!isZeroState && cardWidth > 0 && hairlineHeight > 0 && (
          <View
            style={{
              position: 'absolute',
              top: 10,
              height: hairlineHeight,
              ...(isRTL ? { right: cutoffOffsetPx } : { left: cutoffOffsetPx }),
              width: 0,
              zIndex: 1,
              overflow: 'visible',
            }}
          >
            <View
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: -1,
                width: 2,
                opacity: 0.45,
              }}
            >
              <Svg width={2} height={hairlineHeight}>
                <Line
                  x1="1"
                  y1="0"
                  x2="1"
                  y2={hairlineHeight}
                  stroke={textMutedColor}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              </Svg>
            </View>
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.sfSemiBold,
                styles.tabularNums,
                {
                  position: 'absolute',
                  bottom: 0,
                  ...labelSideStyle,
                  color: textSecondaryColor,
                },
              ]}
              className="text-[11px]"
            >
              Min {globalTarget}%
            </Text>
          </View>
        )}
      </View>
    );
  }
);

HorizonMeterLayer.displayName = 'HorizonMeterLayer';

interface HeroAttendanceCardProps {
  stats: PooledStats;
}

export const HeroAttendanceCard: React.FC<HeroAttendanceCardProps> = ({ stats }) => {
  const router = useRouter();
  const { colors, radii, ergonomics, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion();

  const isRTL = I18nManager.isRTL;
  const [showRatio, setShowRatio] = useState(false);
  const [upperHeight, setUpperHeight] = useState(0);
  const [meterSize, setMeterSize] = useState({ width: 0, height: 0 });
  const cardWidth = meterSize.width;
  const cardHeight = meterSize.height;

  const rawSafeAttended = Number.isFinite(stats.totalAttended)
    ? Math.max(0, Math.round(stats.totalAttended))
    : 0;
  const safeHeld = Number.isFinite(stats.totalHeld)
    ? Math.max(0, Math.round(stats.totalHeld))
    : 0;
  const safeAttended = Math.min(safeHeld, rawSafeAttended);
  const safeTarget = Number.isFinite(stats.globalTarget)
    ? Math.min(100, Math.max(0, stats.globalTarget))
    : 75;
  const isZeroState = safeHeld === 0 || stats.statusTier === 'neutral';
  const clampedPct = isZeroState
    ? 0
    : Number.isFinite(stats.pooledPercentage)
    ? Math.min(100, Math.max(0, stats.pooledPercentage))
    : 0;
  const displayPct = clampedPct < safeTarget ? Math.floor(clampedPct) : Math.round(clampedPct);
  const targetPct = safeTarget;
  const showLeadingEdge =
    !isZeroState &&
    clampedPct > 36 &&
    clampedPct < 99.5 &&
    Math.abs(clampedPct - targetPct) > 1.5;

  const hasSubjectsAtRisk = !isZeroState && stats.subjectsBelowTarget > 0;
  const effectiveTier: 'neutral' | 'safe' | 'warning' | 'danger' = isZeroState
    ? 'neutral'
    : stats.statusTier === 'danger'
    ? 'danger'
    : stats.statusTier === 'warning' || hasSubjectsAtRisk
    ? 'warning'
    : 'safe';

  const tierIndex =
    effectiveTier === 'neutral'
      ? 0
      : effectiveTier === 'safe'
      ? 1
      : effectiveTier === 'warning'
      ? 2
      : 3;

  const ctaScale = useSharedValue(1);
  const upperScale = useSharedValue(1);
  const fillTranslateX = useSharedValue(0);
  const tierProgress = useSharedValue(tierIndex);

  // Smooth tier color transitions across status boundaries
  useEffect(() => {
    if (shouldReduceMotion) {
      tierProgress.set(tierIndex);
    } else {
      tierProgress.set(withTiming(tierIndex, { duration: 220, easing: EASE_OUT }));
    }
  }, [tierIndex, shouldReduceMotion, tierProgress]);

  // Drive GPU-thread translateX whenever percentage or measured width updates
  useEffect(() => {
    if (cardWidth <= 0) return;
    const rawOffset = cardWidth * (1 - clampedPct / 100);
    const targetX = isRTL ? rawOffset : -rawOffset;
    if (Math.abs(fillTranslateX.get() - targetX) < 0.5) return;
    if (shouldReduceMotion) {
      fillTranslateX.set(targetX);
    } else {
      fillTranslateX.set(withSpring(targetX, HORIZON_SPRING));
    }
  }, [clampedPct, cardWidth, isRTL, shouldReduceMotion, fillTranslateX]);

  const handleMeterLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width: w, height: h } = e.nativeEvent.layout;
      if (w > 0 && h > 0 && (Math.abs(w - cardWidth) > 0.5 || Math.abs(h - cardHeight) > 0.5)) {
        // Snap initial position before animating subsequent width changes
        if (cardWidth === 0) {
          const rawOffset = w * (1 - clampedPct / 100);
          fillTranslateX.set(isRTL ? rawOffset : -rawOffset);
        }
        setMeterSize({ width: w, height: h });
      }
    },
    [cardWidth, cardHeight, clampedPct, isRTL, fillTranslateX]
  );

  const upperAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: upperScale.get() }],
  }));

  const fillAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: fillTranslateX.get() }],
  }));

  const ctaAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.get() }],
  }));

  const animatedBadgeTextStyle = useAnimatedStyle(() => ({
    color: isDark
      ? interpolateColor(
          tierProgress.get(),
          [0, 1, 2, 3],
          [colors.textSecondary, colors.statusSafe, colors.statusWarning, colors.statusDanger]
        )
      : isZeroState
      ? colors.textSecondary
      : colors.text,
  }));

  const animatedBadgeTintStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      tierProgress.get(),
      [0, 1, 2, 3],
      [colors.actionBg, colors.statusSafe, colors.statusWarning, colors.statusDanger]
    ),
    opacity: isZeroState ? 1 : isDark ? 0.16 : 0.14,
  }));

  const animatedDividerStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      tierProgress.get(),
      [0, 1, 2, 3],
      [colors.textSecondary, colors.statusSafe, colors.statusWarning, colors.statusDanger]
    ),
    opacity: isDark ? 0.18 : 0.14,
  }));

  const ratioDigits = `${safeAttended}${safeHeld}`.length;
  const ratioScale = ratioDigits >= 8 ? 0.72 : ratioDigits >= 6 ? 0.84 : 1;

  const numberFlowStyle = useMemo(
    () => ({ ...styles.numberFlow, color: colors.text }),
    [colors.text]
  );

  const numberFlowRatioStyle = useMemo(
    () => ({
      ...styles.numberFlow,
      fontSize: Math.round(52 * ratioScale),
      lineHeight: Math.round(58 * ratioScale),
      color: colors.text,
    }),
    [colors.text, ratioScale]
  );

  const numberFlowHeldStyle = useMemo(
    () => ({
      ...styles.numberFlowHeld,
      fontSize: Math.round(28 * ratioScale),
      lineHeight: Math.round(34 * ratioScale),
      color: colors.textSecondary,
    }),
    [colors.textSecondary, ratioScale]
  );

  const ratioHeldOffsetStyle = useMemo(
    () => ({
      marginStart: 2,
      marginBottom: Math.round(9 * ratioScale),
    }),
    [ratioScale]
  );

  const showRecoveryLink =
    !isZeroState && (stats.statusTier === 'danger' || stats.subjectsBelowTarget > 0);
  const showFooter = showRecoveryLink || isZeroState;

  const handleUpperLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setUpperHeight((prev) => (Math.abs(prev - h) > 0.5 ? h : prev));
  }, []);

  const statusToken =
    effectiveTier === 'neutral'
      ? colors.textSecondary
      : effectiveTier === 'danger'
      ? colors.statusDanger
      : effectiveTier === 'warning'
      ? colors.statusWarning
      : colors.statusSafe;

  const badgeLabel =
    effectiveTier === 'neutral'
      ? 'No Data'
      : effectiveTier === 'danger'
      ? 'Below Target'
      : hasSubjectsAtRisk
      ? `${stats.subjectsBelowTarget} at Risk`
      : effectiveTier === 'warning'
      ? 'Thin Margin'
      : 'Safe';

  const summarySubtitle = isZeroState
    ? 'No classes recorded yet'
    : stats.subjectsBelowTarget === 0
    ? 'All subjects safe'
    : `${stats.subjectsBelowTarget} ${
        stats.subjectsBelowTarget === 1 ? 'subject' : 'subjects'
      } below target`;

  const accessibilitySummary = isZeroState
    ? `Overall attendance: no classes recorded yet. Target ${safeTarget} percent.`
    : showRatio
    ? `Overall attendance ${safeAttended} of ${safeHeld} classes, ${badgeLabel}. Target ${safeTarget} percent. ${summarySubtitle}.`
    : `Overall attendance ${displayPct} percent, ${badgeLabel}. Target ${safeTarget} percent. ${summarySubtitle}.`;

  return (
    <View
      style={[
        styles.cardContainer,
        {
          borderRadius: radii.card,
          borderCurve: 'continuous',
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          borderWidth: 1,
          shadowColor: colors.cardShadow,
          shadowOpacity: isDark ? 0.3 : 1,
          elevation: isDark ? 4 : 2,
          overflow: 'hidden',
        },
      ]}
      className="mx-4 my-2 p-5"
    >
      {/* Full-bleed Meter Container (shared coordinate space for fill + cutoff hairline) */}
      <HorizonMeterLayer
        cardWidth={cardWidth}
        cardHeight={cardHeight}
        upperHeight={upperHeight}
        isZeroState={isZeroState}
        showLeadingEdge={showLeadingEdge}
        statusToken={statusToken}
        isDark={isDark}
        isRTL={isRTL}
        targetPct={targetPct}
        globalTarget={safeTarget}
        textMutedColor={colors.textMuted}
        textSecondaryColor={colors.textSecondary}
        fillAnimStyle={fillAnimStyle}
        onLayout={handleMeterLayout}
      />

      {/* Foreground Content */}
      <View style={{ zIndex: 2 }}>
        <View onLayout={handleUpperLayout}>
          {/* Top Row: Label & Status Badge */}
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <Text
              style={[
                styles.sfSemiBold,
                { letterSpacing: 0.8, color: colors.textMuted },
              ]}
              className="text-[11px] uppercase"
            >
              OVERALL ATTENDANCE
            </Text>
            {!isZeroState && (
              <View className="flex-row items-center" style={{ gap: 4 }}>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: radii.pill,
                    backgroundColor: !showRatio ? colors.textSecondary : colors.textDim,
                  }}
                />
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: radii.pill,
                    backgroundColor: showRatio ? colors.textSecondary : colors.textDim,
                  }}
                />
              </View>
            )}
          </View>
          <View
            style={{
              borderRadius: radii.pill,
              borderCurve: 'continuous',
              backgroundColor: colors.card,
              overflow: 'hidden',
            }}
            className="px-3 py-1"
          >
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, animatedBadgeTintStyle]}
            />
            <Animated.Text
              style={[styles.sfSemiBold, { letterSpacing: -0.1 }, animatedBadgeTextStyle]}
              className="text-xs"
            >
              {badgeLabel}
            </Animated.Text>
          </View>
        </View>

        <Animated.View style={upperAnimStyle}>
          <TouchableOpacity
            activeOpacity={0.92}
            delayPressIn={0}
            disabled={isZeroState}
            onPressIn={() => {
              if (!isZeroState && !shouldReduceMotion) {
                upperScale.set(withTiming(0.985, { duration: 100, easing: EASE_OUT }));
              }
            }}
            onPressOut={() => {
              if (!isZeroState && !shouldReduceMotion) {
                upperScale.set(withTiming(1, { duration: 150, easing: EASE_OUT }));
              }
            }}
            onPress={() => {
              Haptics.selectionAsync();
              setShowRatio((prev) => !prev);
            }}
            accessibilityRole="button"
            accessibilityLabel={accessibilitySummary}
            accessibilityHint={
              isZeroState ? undefined : 'Double tap to switch between percentage and class count'
            }
            accessibilityValue={
              showRatio && !isZeroState
                ? { text: `${safeAttended} of ${safeHeld} classes` }
                : { min: 0, max: 100, now: isZeroState ? 0 : displayPct }
            }
            accessibilityLiveRegion="polite"
          >

            {/* Hero Readout (% or Attended/Held) */}
            {isZeroState ? (
              <Text
                maxFontSizeMultiplier={1.25}
                style={[styles.numberFlow, { color: colors.textDim }]}
                className="my-1"
              >
                —%
              </Text>
            ) : (
              <View className="my-1" style={{ minHeight: 58, justifyContent: 'center' }}>
                {showRatio ? (
                  <Animated.View
                    key="ratio"
                    entering={shouldReduceMotion ? undefined : FadeIn.duration(160)}
                    style={{ justifyContent: 'center' }}
                  >
                    <View className="flex-row items-end">
                      <NumberFlow
                        value={safeAttended}
                        style={numberFlowRatioStyle}
                      />
                      <View style={ratioHeldOffsetStyle}>
                        <NumberFlow
                          value={safeHeld}
                          prefix="/"
                          style={numberFlowHeldStyle}
                        />
                      </View>
                    </View>
                  </Animated.View>
                ) : (
                  <Animated.View
                    key="percent"
                    entering={shouldReduceMotion ? undefined : FadeIn.duration(160)}
                    style={{ justifyContent: 'center' }}
                  >
                    <NumberFlow
                      value={displayPct}
                      suffix="%"
                      style={numberFlowStyle}
                    />
                  </Animated.View>
                )}
              </View>
            )}

            {/* Target and Below-Target Counter */}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={1.35}
              style={[
                styles.sfMedium,
                { letterSpacing: -0.1, color: colors.textSecondary },
              ]}
              className="text-[13px] mt-1"
            >
              {summarySubtitle}
            </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>

        {showFooter && (
          <View className="mt-2.5 pt-2.5">
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 1,
                },
                isZeroState
                  ? { backgroundColor: colors.divider }
                  : animatedDividerStyle,
              ]}
            />
            <Animated.View style={ctaAnimStyle}>
              <TouchableOpacity
                activeOpacity={0.8}
                delayPressIn={0}
                hitSlop={{
                  top: Math.max(12, Math.ceil((ergonomics.minHitbox - 18) / 2)),
                  bottom: Math.max(16, Math.ceil((ergonomics.minHitbox - 18) / 2)),
                  left: 16,
                  right: 16,
                }}
                onPressIn={() => {
                  if (!shouldReduceMotion) {
                    ctaScale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT }));
                  }
                }}
                onPressOut={() => {
                  if (!shouldReduceMotion) {
                    ctaScale.set(withTiming(1, { duration: 160, easing: EASE_OUT }));
                  }
                }}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push(
                    isZeroState
                      ? '/(tabs)/subjects'
                      : { pathname: '/planner', params: { mode: 'attend' } }
                  );
                }}
                accessibilityRole="button"
                accessibilityLabel={isZeroState ? 'Set up subjects' : 'Plan your recovery'}
                className="flex-row items-center justify-between"
              >
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.sfBold,
                    {
                      letterSpacing: -0.15,
                      color: isZeroState ? colors.textSecondary : isDark ? statusToken : colors.text,
                    },
                  ]}
                  className="text-[13px]"
                >
                  {isZeroState ? 'Set up subjects' : 'Plan your recovery'}
                </Text>
                <ArrowRightIcon
                  size={15}
                  color={isZeroState ? colors.textSecondary : statusToken}
                  strokeWidth={2.2}
                />
              </TouchableOpacity>
            </Animated.View>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
  },
  numberFlow: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_800ExtraBold',
      default: undefined,
    }),
    fontSize: 52,
    fontWeight: '800',
    lineHeight: 58,
    letterSpacing: -1.56,
    fontVariant: ['tabular-nums'],
  },
  numberFlowHeld: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_700Bold',
      default: undefined,
    }),
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  tabularNums: {
    fontVariant: ['tabular-nums'],
  },
  sfMedium: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_500Medium',
      default: undefined,
    }),
  },
  sfSemiBold: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_600SemiBold',
      default: undefined,
    }),
  },
  sfBold: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_700Bold',
      default: undefined,
    }),
  },
});