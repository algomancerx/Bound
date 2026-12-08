import React from 'react';
import { View, Text, Platform, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { NumberFlow } from 'number-flow-react-native';
import { PooledStats } from '../types';
import { useTheme } from '../utils/theme';
import { Haptics } from '../utils/haptics';
import { ArrowRightIcon } from './icons';
import { ProgressBar } from './ProgressBar';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface HeroAttendanceCardProps {
  stats: PooledStats;
}

export const HeroAttendanceCard: React.FC<HeroAttendanceCardProps> = ({ stats }) => {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const ctaScale = useSharedValue(1);
  const ctaAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.get() }],
  }));

  const isZeroState = stats.totalHeld === 0 || stats.statusTier === 'neutral';
  const showRecoveryLink =
    !isZeroState && (stats.statusTier === 'warning' || stats.statusTier === 'danger');

  // Tier-based chromatic atmosphere
  const tierConfig = {
    neutral: {
      cardBg: colors.card,
      labelColor: colors.textMuted,
      trackBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
      progressColor: isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(0, 0, 0, 0.15)',
      subtitleColor: colors.textMuted,
      badgeBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
      badgeText: colors.textSecondary,
      badgeLabel: 'No Data',
    },
    safe: {
      cardBg: isDark ? '#0B2317' : '#EAF8F0',
      labelColor: isDark ? 'rgba(61, 220, 132, 0.85)' : '#0D8A33',
      trackBg: isDark ? '#143D27' : '#C8EED9',
      progressColor: isDark ? '#3DDC84' : '#0D8A33',
      subtitleColor: isDark ? 'rgba(167, 243, 208, 0.80)' : '#047857',
      badgeBg: isDark ? 'rgba(61, 220, 132, 0.15)' : 'rgba(13, 138, 51, 0.12)',
      badgeText: isDark ? '#3DDC84' : '#0D8A33',
      badgeLabel: 'Safe',
    },
    warning: {
      cardBg: isDark ? '#221607' : '#FEF9C3',
      labelColor: isDark ? 'rgba(255, 176, 32, 0.85)' : '#B26A00',
      trackBg: isDark ? '#3D270E' : '#FDE68A',
      progressColor: isDark ? '#FFB020' : '#B26A00',
      subtitleColor: isDark ? 'rgba(253, 230, 138, 0.80)' : '#92400E',
      badgeBg: isDark ? 'rgba(255, 176, 32, 0.18)' : 'rgba(178, 106, 0, 0.14)',
      badgeText: isDark ? '#FFB020' : '#B26A00',
      badgeLabel: 'Near Target',
    },
    danger: {
      cardBg: isDark ? '#240B12' : '#FFE4E6',
      labelColor: isDark ? 'rgba(255, 107, 114, 0.85)' : '#D1323A',
      trackBg: isDark ? '#3D121B' : '#FECDD3',
      progressColor: isDark ? '#FF6B72' : '#D1323A',
      subtitleColor: isDark ? 'rgba(254, 205, 211, 0.80)' : '#9F1239',
      badgeBg: isDark ? 'rgba(255, 107, 114, 0.18)' : 'rgba(209, 50, 58, 0.14)',
      badgeText: isDark ? '#FF6B72' : '#D1323A',
      badgeLabel: 'Below Target',
    },
  };

  const currentTier = isZeroState ? tierConfig.neutral : (tierConfig[stats.statusTier] || tierConfig.safe);

  const summarySubtitle = isZeroState
    ? `Target ${stats.globalTarget}% · No classes recorded yet`
    : stats.subjectsBelowTarget === 0
    ? `Target ${stats.globalTarget}% · All subjects safe`
    : `Target ${stats.globalTarget}% · ${stats.subjectsBelowTarget} ${
        stats.subjectsBelowTarget === 1 ? 'subject' : 'subjects'
      } below target`;

  return (
    <View
      style={[
        styles.cardContainer,
        {
          borderRadius: 28,
          borderCurve: 'continuous',
          backgroundColor: currentTier.cardBg,
          shadowColor: colors.cardShadow,
          borderWidth: 1,
          borderColor: isZeroState
            ? (isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)')
            : 'transparent',
        },
      ]}
      className="mx-4 my-2 p-5"
    >
      {/* Top Row: Label & Status Badge */}
      <View className="flex-row items-center justify-between mb-2">
        <Text
          style={[
            styles.sfText,
            { letterSpacing: 0.8, color: currentTier.labelColor },
          ]}
          className="text-[11px] font-semibold uppercase"
        >
          OVERALL ATTENDANCE
        </Text>
        <View
          style={{
            borderRadius: 999,
            borderCurve: 'continuous',
            backgroundColor: currentTier.badgeBg,
          }}
          className="px-3 py-1"
        >
          <Text
            style={[
              styles.sfText,
              { letterSpacing: -0.1, color: currentTier.badgeText },
            ]}
            className="text-xs font-bold"
          >
            {currentTier.badgeLabel}
          </Text>
        </View>
      </View>

      {/* Hero Percentage Display with Figtree 52/800 Optical Sizing & NumberFlow animation */}
      {isZeroState ? (
        <Text
          style={[
            styles.heroNumber,
            {
              letterSpacing: -1.56,
              color: isDark ? 'rgba(255, 255, 255, 0.40)' : 'rgba(0, 0, 0, 0.35)',
              fontSize: 52,
              fontWeight: '800',
              lineHeight: 58,
            },
          ]}
          className="my-0.5"
        >
          —%
        </Text>
      ) : (
        <View className="my-0.5">
          <NumberFlow
            value={Math.round(stats.pooledPercentage)}
            suffix="%"
            style={{
              fontFamily: Platform.select({
                ios: 'System',
                android: 'Figtree_800ExtraBold',
                default: undefined,
              }),
              fontSize: 52,
              fontWeight: '800',
              letterSpacing: -1.56,
              color: isDark ? '#F5F5F7' : '#111114',
            }}
          />
        </View>
      )}

      {/* Progress Bar Track with Arc-inspired GPU-driven Fill */}
      <ProgressBar
        value={stats.pooledPercentage}
        tier={stats.statusTier}
        isZeroState={isZeroState}
        height={10}
        className="my-3"
      />

      {/* Target and Below-Target Counter */}
      <Text
        style={[
          styles.sfText,
          { letterSpacing: -0.1, color: currentTier.subtitleColor },
        ]}
        className="text-[13px] font-medium"
      >
        {summarySubtitle}
      </Text>

      {showRecoveryLink && (
        <Animated.View style={ctaAnimStyle} className="mt-3 pt-3" >
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 1,
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : 'rgba(0, 0, 0, 0.06)',
            }}
          />
          <TouchableOpacity
            activeOpacity={0.8}
            delayPressIn={0}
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
              Haptics.selectionAsync();
              router.push('/planner?mode=attend');
            }}
            accessibilityRole="button"
            accessibilityLabel="Plan your recovery"
            className="flex-row items-center justify-between"
          >
            <Text
              style={[
                styles.sfText,
                { letterSpacing: -0.15, color: currentTier.badgeText },
              ]}
              className="text-[13px] font-bold"
            >
              Plan your recovery
            </Text>
            <ArrowRightIcon size={15} color={currentTier.badgeText} strokeWidth={2.2} />
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 4,
  },
  heroNumber: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_800ExtraBold',
      default: undefined,
    }),
    fontVariant: ['tabular-nums'],
  },
  sfText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_600SemiBold',
      default: undefined,
    }),
  },
});
