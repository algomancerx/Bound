import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import type { PaywallFocusSubject } from '../../domain/paywall';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import {
  EASE_OUT,
  PAYWALL_ACCENT_DARK,
  SOLID_GREEN_FILL,
} from './AmbientGlow';

interface TrajectoryHeroProps {
  headline: string;
  subtitle: string;
  focusSubject: PaywallFocusSubject;
  targetPct: number;
  isDark: boolean;
  textAccentColor: string;
  reducedMotion: boolean;
}

const CHART_HEIGHT = 96;
const VIEWBOX_WIDTH = 320;
const CUTOFF_Y = 54;

/**
 * Computes a truthful SVG starting Y coordinate relative to the dashed target cutoff line
 * so a student at 90% never sees their dot plotted below 75%.
 */
function computeStartY(percentage: number, targetPct: number): number {
  const delta = percentage - targetPct; // positive = above target, negative = below
  const mapped = CUTOFF_Y - delta * 1.45;
  return Math.max(24, Math.min(72, Math.round(mapped)));
}

/**
 * Speak-inspired frameless hero:
 * Open-canvas headline over a truthful trajectory curve comparing
 * "With Pro" (staying safely above cutoff) vs "Without" (drifting below).
 * Animates strictly with GPU-composited transform + opacity (zero width/layout animation).
 */
export const TrajectoryHero: React.FC<TrajectoryHeroProps> = ({
  headline,
  subtitle,
  focusSubject,
  targetPct,
  isDark,
  textAccentColor,
  reducedMotion,
}) => {
  const { colors } = useTheme();
  const [chartWidth, setChartWidth] = useState(0);

  const proOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const proShiftX = useSharedValue(reducedMotion ? 0 : -12);
  const dotOpacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      proOpacity.set(1);
      proShiftX.set(0);
      dotOpacity.set(1);
      return;
    }
    proOpacity.set(withTiming(1, { duration: 420, easing: EASE_OUT }));
    proShiftX.set(withTiming(0, { duration: 460, easing: EASE_OUT }));
    dotOpacity.set(withDelay(240, withTiming(1, { duration: 220, easing: EASE_OUT })));
  }, [reducedMotion, proOpacity, proShiftX, dotOpacity]);

  const proCurveStyle = useAnimatedStyle(() => ({
    opacity: proOpacity.get(),
    transform: [{ translateX: proShiftX.get() }],
  }));

  const labelFadeStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.get(),
  }));

  const proLineColor = isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL;
  const withoutLineColor = isDark ? 'rgba(245, 245, 247, 0.34)' : 'rgba(17, 17, 20, 0.28)';
  const cutoffStroke = isDark ? 'rgba(255, 176, 32, 0.58)' : 'rgba(178, 106, 0, 0.48)';
  const cutoffTextColor = isDark ? '#FFB020' : '#92400E';

  const startY = useMemo(
    () =>
      focusSubject.isPlaceholder
        ? 60
        : computeStartY(focusSubject.percentage, targetPct),
    [focusSubject.isPlaceholder, focusSubject.percentage, targetPct]
  );

  // "With Pro" ends comfortably above the cutoff; "Without" drifts below
  const proEndY = Math.min(16, startY - 12);
  const withoutEndY = Math.max(CUTOFF_Y + 22, startY + 14);

  const proPath = useMemo(() => {
    const c1y = Math.round(startY - (startY - proEndY) * 0.22);
    const c2y = Math.round(proEndY + (startY - proEndY) * 0.22);
    return `M 8 ${startY} C 92 ${c1y}, 188 ${c2y}, 308 ${proEndY}`;
  }, [startY, proEndY]);

  const proAreaPath = `${proPath} L 308 ${CHART_HEIGHT} L 8 ${CHART_HEIGHT} Z`;

  const withoutPath = useMemo(() => {
    const c1y = Math.round(startY + (withoutEndY - startY) * 0.22);
    const c2y = Math.round(withoutEndY - (withoutEndY - startY) * 0.2);
    return `M 8 ${startY} C 96 ${c1y}, 196 ${c2y}, 308 ${withoutEndY}`;
  }, [startY, withoutEndY]);

  const startLabel = !focusSubject.isPlaceholder
    ? `${focusSubject.code} · ${focusSubject.percentage.toFixed(0)}%`
    : 'Today';

  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={[styles.headline, { color: colors.text }]}>
        {headline}
      </Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        {subtitle}
      </Text>

      <View
        onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
        style={styles.chartContainer}
        accessible
        accessibilityLabel={`Attendance projection chart: with Pro stays safely above your ${targetPct} percent target, while without planning drifts below.`}
      >
        {/* Base SVG: cutoff line + "Without" baseline */}
        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
        >
          <Line
            x1="0"
            y1={CUTOFF_Y}
            x2={VIEWBOX_WIDTH}
            y2={CUTOFF_Y}
            stroke={cutoffStroke}
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          <Path
            d={withoutPath}
            fill="none"
            stroke={withoutLineColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="3 4"
          />
          <Circle cx="308" cy={withoutEndY} r="3" fill={withoutLineColor} />
          <Circle cx="8" cy={startY} r="3.5" fill={colors.textMuted} />
        </Svg>

        {/* GPU-composited "With Pro" curve overlay */}
        <Animated.View style={[StyleSheet.absoluteFill, proCurveStyle]}>
          <Svg
            width="100%"
            height={CHART_HEIGHT}
            viewBox={`0 0 ${VIEWBOX_WIDTH} ${CHART_HEIGHT}`}
            preserveAspectRatio="none"
          >
            <Defs>
              <LinearGradient id="boundProArea" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={proLineColor} stopOpacity={isDark ? 0.24 : 0.15} />
                <Stop offset="100%" stopColor={proLineColor} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={proAreaPath} fill="url(#boundProArea)" />
            <Path
              d={proPath}
              fill="none"
              stroke={proLineColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>

        {/* Endpoint glow dot aligned with (308/320, proEndY) */}
        {chartWidth > 0 && (
          <Animated.View
            style={[
              styles.endDotAnchor,
              {
                left: chartWidth * (308 / VIEWBOX_WIDTH) - 9,
                top: proEndY - 9,
              },
              labelFadeStyle,
            ]}
          >
            <View
              style={[
                styles.endDotHalo,
                {
                  backgroundColor: isDark
                    ? 'rgba(61, 220, 132, 0.24)'
                    : 'rgba(10, 133, 53, 0.18)',
                },
              ]}
            />
            <View style={[styles.endDotCore, { backgroundColor: proLineColor }]} />
          </Animated.View>
        )}

        {/* Unboxed labels with WCAG AA contrast */}
        <Animated.View
          style={[
            styles.proTagWrap,
            { top: Math.max(0, proEndY - 12), right: 28 },
            labelFadeStyle,
          ]}
        >
          <Text maxFontSizeMultiplier={1.25} style={[styles.proTag, { color: textAccentColor }]}>
            With Pro
          </Text>
        </Animated.View>

        <View style={[styles.cutoffTagWrap, { top: CUTOFF_Y - 16 }]}>
          <Text
            maxFontSizeMultiplier={1.25}
            style={[styles.cutoffTag, styles.tabular, { color: cutoffTextColor }]}
          >
            {targetPct}%
          </Text>
        </View>

        <View style={styles.bottomAxisRow}>
          <Text
            maxFontSizeMultiplier={1.25}
            style={[styles.axisLabel, styles.tabular, { color: colors.textMuted }]}
          >
            {startLabel}
          </Text>
          <Text maxFontSizeMultiplier={1.25} style={[styles.axisLabel, { color: colors.textMuted }]}>
            Without
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    paddingTop: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  headline: {
    fontFamily: fontFamilyNames.extraBold,
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 34,
    letterSpacing: -0.75,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 5,
    paddingHorizontal: 10,
  },
  chartContainer: {
    marginTop: 12,
    height: CHART_HEIGHT,
    position: 'relative',
    justifyContent: 'center',
  },
  endDotAnchor: {
    position: 'absolute',
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endDotHalo: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  endDotCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  proTagWrap: {
    position: 'absolute',
  },
  proTag: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  cutoffTagWrap: {
    position: 'absolute',
    right: 2,
  },
  cutoffTag: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 10.5,
    fontWeight: '700',
  },
  bottomAxisRow: {
    position: 'absolute',
    left: 2,
    right: 2,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  axisLabel: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 10.5,
  },
});
