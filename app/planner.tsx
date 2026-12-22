import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import RNDateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { NumberFlow } from 'number-flow-react-native';
import { useAttendanceStore } from '../src/store/useAttendanceStore';
import { useTheme } from '../src/utils/theme';
import { Haptics } from '../src/utils/haptics';
import { fontFamilyNames } from '../src/utils/typography';
import { getTodayDateString } from '../src/domain/attendance';
import {
  planLeaveImpact,
  findDateUntilSafe,
  getLeavePresetDates,
  formatShortPlannerDate,
  SubjectLeaveImpact,
  PlannerMode,
} from '../src/domain/planner';
import { ProgressBar } from '../src/components/ProgressBar';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowRightIcon,
  CalendarIcon,
  LockIcon,
  ZapIcon,
  SubjectsIcon,
} from '../src/components/icons';

// Emil Kowalski strong ease-out curve for crisp UI transitions
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function parseYMD(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface TactileButtonProps {
  onPress: () => void;
  disabled?: boolean;
  style?: any;
  className?: string;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
  hitSlop?: any;
  children: React.ReactNode;
}

const PlannerTactileButton: React.FC<TactileButtonProps> = ({
  onPress,
  disabled = false,
  style,
  className = '',
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  children,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (disabled || shouldReduceMotion) return;
    scale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT }));
  };

  const handlePressOut = () => {
    if (disabled || shouldReduceMotion) return;
    scale.set(withTiming(1, { duration: 160, easing: EASE_OUT }));
  };

  return (
    <Animated.View style={animatedStyle}>
      <TouchableOpacity
        activeOpacity={0.85}
        delayPressIn={0}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        hitSlop={hitSlop}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        style={style}
        className={className}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

interface StaggerItemProps {
  index: number;
  children: React.ReactNode;
}

const StaggerEntrance: React.FC<StaggerItemProps> = ({ index, children }) => {
  const shouldReduceMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(shouldReduceMotion ? 0 : 8);

  useEffect(() => {
    const delayMs = shouldReduceMotion ? 0 : Math.min(index, 4) * 40;
    opacity.set(withDelay(delayMs, withTiming(1, { duration: 220, easing: EASE_OUT })));
    if (!shouldReduceMotion) {
      translateY.set(withDelay(delayMs, withTiming(0, { duration: 220, easing: EASE_OUT })));
    }
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
};

const UnlockedRowReveal: React.FC<{
  index: number;
  animate: boolean;
  children: React.ReactNode;
}> = ({ index, animate, children }) => {
  const shouldReduceMotion = useReducedMotion();
  const opacity = useSharedValue(animate ? 0 : 1);
  const translateY = useSharedValue(animate && !shouldReduceMotion ? 14 : 0);
  const scale = useSharedValue(animate && !shouldReduceMotion ? 0.94 : 1);

  useEffect(() => {
    if (!animate) {
      opacity.set(1);
      translateY.set(0);
      scale.set(1);
      return;
    }

    const delayMs = shouldReduceMotion ? 0 : Math.min(index, 6) * 55;
    opacity.set(
      withDelay(delayMs, withTiming(1, { duration: 280, easing: EASE_OUT }))
    );
    if (!shouldReduceMotion) {
      translateY.set(
        withDelay(delayMs, withTiming(0, { duration: 280, easing: EASE_OUT }))
      );
      scale.set(
        withDelay(delayMs, withTiming(1, { duration: 280, easing: EASE_OUT }))
      );
    }
  }, [animate, index, shouldReduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
};

const ModeSegmentedControl: React.FC<{
  mode: PlannerMode;
  onChange: (nextMode: PlannerMode) => void;
}> = ({ mode, onChange }) => {
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useSharedValue(0);

  const segmentWidth = trackWidth > 8 ? (trackWidth - 8) / 2 : 0;

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const targetX = mode === 'attend' ? segmentWidth : 0;
    if (shouldReduceMotion) {
      translateX.set(targetX);
    } else {
      translateX.set(
        withSpring(targetX, {
          duration: 240,
          dampingRatio: 1,
        })
      );
    }
  }, [mode, segmentWidth, shouldReduceMotion]);

  const pillAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
          setTrackWidth(w);
        }
      }}
      style={{
        backgroundColor: colors.actionBg,
        borderRadius: 16,
        borderCurve: 'continuous',
        padding: 4,
        position: 'relative',
      }}
      className="flex-row items-center mb-3"
    >
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: 4,
              width: segmentWidth,
              borderRadius: 12,
              borderCurve: 'continuous',
              backgroundColor: isDark ? '#FFFFFF' : '#111114',
            },
            pillAnimStyle,
          ]}
        />
      )}

      {(['skip', 'attend'] as const).map((option) => {
        const isActive = mode === option;
        return (
          <TouchableOpacity
            key={option}
            activeOpacity={0.85}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => {
              if (mode !== option) {
                Haptics.selectionAsync();
                onChange(option);
              }
            }}
            className="flex-1 py-2 items-center justify-center"
          >
            <Text
              style={[
                styles.sfText,
                {
                  color: isActive
                    ? isDark ? '#0F1014' : '#FFFFFF'
                    : colors.textSecondary,
                  fontFamily: fontFamilyNames.bold,
                  letterSpacing: -0.15,
                },
              ]}
              className="text-[13px]"
            >
              {option === 'skip' ? 'Skip' : 'Attend'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const ImpactSubjectRow: React.FC<{
  impact: SubjectLeaveImpact;
  mode: PlannerMode;
  isFocused: boolean;
  isLast: boolean;
  onPress: () => void;
}> = ({ impact, mode, isFocused, isLast, onPress }) => {
  const { colors, isDark } = useTheme();
  const { subject, before, after, skippedCount, droppedBelowTarget, reachedTarget } = impact;

  const isZero = after.totalHeld === 0;
  const isDanger = !isZero && after.isBelow;
  const isWarning = !isZero && after.isClose;

  const statusColor = isZero
    ? colors.textMuted
    : isDanger
    ? isDark ? '#FF6B72' : '#D1323A'
    : isWarning
    ? isDark ? '#FFB020' : '#92400E'
    : isDark ? '#3DDC84' : '#0D8A33';

  const safeGreen = isDark ? '#3DDC84' : '#0D8A33';
  const countColor =
    mode === 'attend'
      ? reachedTarget
        ? safeGreen
        : colors.textMuted
      : droppedBelowTarget
      ? statusColor
      : colors.textMuted;

  const beforeLabel = before.totalHeld === 0 ? '—%' : `${before.percentage.toFixed(1)}%`;
  const afterLabel = after.totalHeld === 0 ? '—%' : `${after.percentage.toFixed(1)}%`;
  const actionCountPhrase =
    skippedCount > 0
      ? `, ${skippedCount} ${mode === 'attend' ? 'attended' : 'skipped'}`
      : '';

  return (
    <PlannerTactileButton
      onPress={onPress}
      accessibilityLabel={`${subject.name}${actionCountPhrase}, ${beforeLabel} to ${afterLabel}`}
      style={{
        borderBottomColor: isDark
          ? 'rgba(255, 255, 255, 0.08)'
          : 'rgba(0, 0, 0, 0.06)',
        borderBottomWidth: isLast || isFocused ? 0 : 1,
        ...(isFocused
          ? {
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.05)'
                : 'rgba(0, 0, 0, 0.035)',
              borderRadius: 14,
              borderCurve: 'continuous',
              paddingHorizontal: 10,
              marginHorizontal: -10,
            }
          : null),
      }}
      className="py-3.5"
    >
      {/* Top Row: Dot + Name | Simulated count + Before -> After + Chevron */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center flex-1 min-w-0 pr-3">
          <View
            style={{
              width: 9,
              height: 9,
              borderRadius: 4.5,
              backgroundColor: subject.color,
              marginRight: 9,
              flexShrink: 0,
            }}
          />
          <Text
            style={[
              styles.sfText,
              {
                color: isDanger ? statusColor : colors.text,
                fontFamily: fontFamilyNames.semiBold,
                letterSpacing: -0.2,
                flex: 1,
                flexShrink: 1,
              },
            ]}
            className="text-[15px]"
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {subject.name}
          </Text>
        </View>

        <View style={{ flexShrink: 0 }} className="flex-row items-center">
          {skippedCount > 0 && (
            <Text
              style={[
                styles.sfText,
                {
                  color: countColor,
                  fontFamily: fontFamilyNames.semiBold,
                  marginRight: 8,
                  fontVariant: ['tabular-nums'],
                },
              ]}
              className="text-[11px]"
            >
              {mode === 'attend' ? `+${skippedCount}` : `-${skippedCount}`}
            </Text>
          )}
          <Text
            style={[
              styles.sfText,
              {
                color: colors.textMuted,
                fontFamily: fontFamilyNames.semiBold,
                fontVariant: ['tabular-nums'],
              },
            ]}
            className="text-[13px]"
          >
            {beforeLabel} →{' '}
          </Text>
          <Text
            style={[
              styles.sfText,
              {
                color: isZero ? colors.textMuted : statusColor,
                fontFamily: fontFamilyNames.bold,
                letterSpacing: -0.3,
                fontVariant: ['tabular-nums'],
              },
            ]}
            className="text-[15px]"
          >
            {afterLabel}
          </Text>
          <View className="ml-1.5">
            <ChevronRightIcon size={13} color={colors.textMuted} strokeWidth={2.4} />
          </View>
        </View>
      </View>

      {/* Progress Bar with target cutoff notch */}
      <ProgressBar
        value={after.percentage}
        isZeroState={isZero}
        target={after.effectiveTarget}
        showNotch={true}
        notchValue={after.effectiveTarget}
        fillColor={isDanger ? statusColor : subject.color || statusColor}
        height={5}
        duration={300}
        className="my-1"
      />
    </PlannerTactileButton>
  );
};

export default function AttendancePlannerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ subjectId?: string; mode?: string }>();
  const { colors, isDark } = useTheme();

  const subjects = useAttendanceStore((state) => state.subjects);
  const scheduleSlots = useAttendanceStore((state) => state.scheduleSlots);
  const sessions = useAttendanceStore((state) => state.sessions);
  const holidays = useAttendanceStore((state) => state.holidays);
  const settings = useAttendanceStore((state) => state.settings);
  const isPro = useAttendanceStore((state) => state.isPro);

  const wasLockedRef = useRef(!isPro);
  const [showUnlockedRows, setShowUnlockedRows] = useState(isPro);
  const [revealProCascade, setRevealProCascade] = useState(false);

  useEffect(() => {
    if (!isPro) {
      wasLockedRef.current = true;
      setShowUnlockedRows(false);
      setRevealProCascade(false);
    }
  }, [isPro]);

  useFocusEffect(
    useCallback(() => {
      if (isPro && wasLockedRef.current) {
        wasLockedRef.current = false;
        setRevealProCascade(true);
        setShowUnlockedRows(true);
        try {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch {}
      } else if (isPro) {
        setShowUnlockedRows(true);
      }
    }, [isPro])
  );

  const todayDate = getTodayDateString();
  const presets = useMemo(() => getLeavePresetDates(todayDate), [todayDate]);

  const initialMode: PlannerMode = params.mode === 'attend' ? 'attend' : 'skip';
  const [mode, setMode] = useState<PlannerMode>(initialMode);

  const untilSafeResult = useMemo(() => {
    return findDateUntilSafe({
      subjects,
      scheduleSlots,
      sessions,
      holidays,
      globalTargetPct: settings.globalTargetPct ?? 75,
      startDate: todayDate,
      focusSubjectId: params.subjectId,
    });
  }, [
    subjects,
    scheduleSlots,
    sessions,
    holidays,
    settings.globalTargetPct,
    todayDate,
    params.subjectId,
  ]);

  const [startDate, setStartDate] = useState<string>(() => {
    if (initialMode === 'attend') {
      return !untilSafeResult.alreadySafe
        ? untilSafeResult.startDate
        : presets.nextWeek.startDate;
    }
    return presets.tomorrow.startDate;
  });

  const [endDate, setEndDate] = useState<string>(() => {
    if (initialMode === 'attend') {
      return !untilSafeResult.alreadySafe
        ? untilSafeResult.endDate
        : presets.nextWeek.endDate;
    }
    return presets.tomorrow.endDate;
  });

  const [iosPicker, setIosPicker] = useState<{
    field: 'start' | 'end';
    date: Date;
  } | null>(null);

  const activePreset = useMemo(() => {
    if (
      mode === 'attend' &&
      startDate === untilSafeResult.startDate &&
      endDate === untilSafeResult.endDate
    ) {
      return 'untilSafe';
    }
    if (
      startDate === presets.tomorrow.startDate &&
      endDate === presets.tomorrow.endDate
    ) {
      return 'tomorrow';
    }
    if (
      mode === 'skip' &&
      startDate === presets.thisWeekend.startDate &&
      endDate === presets.thisWeekend.endDate
    ) {
      return 'weekend';
    }
    if (
      startDate === presets.nextWeek.startDate &&
      endDate === presets.nextWeek.endDate
    ) {
      return 'nextWeek';
    }
    return null;
  }, [mode, startDate, endDate, presets, untilSafeResult]);

  const plan = useMemo(() => {
    return planLeaveImpact({
      mode,
      subjects,
      scheduleSlots,
      sessions,
      holidays,
      globalTargetPct: settings.globalTargetPct ?? 75,
      startDate,
      endDate,
    });
  }, [mode, subjects, scheduleSlots, sessions, holidays, settings.globalTargetPct, startDate, endDate]);

  // If navigated from a specific subject, float it to the top of impacts while preserving worst-first for the rest
  const orderedImpacts = useMemo(() => {
    if (!params.subjectId) return plan.subjectImpacts;
    const focused = plan.subjectImpacts.find((i) => i.subject.id === params.subjectId);
    if (!focused) return plan.subjectImpacts;
    return [focused, ...plan.subjectImpacts.filter((i) => i.subject.id !== params.subjectId)];
  }, [plan.subjectImpacts, params.subjectId]);

  const applyDateUpdate = useCallback(
    (field: 'start' | 'end', nextStr: string) => {
      if (field === 'start') {
        setStartDate(nextStr);
        if (nextStr > endDate) {
          setEndDate(nextStr);
        }
      } else {
        if (nextStr < startDate) {
          setStartDate(nextStr);
          setEndDate(nextStr);
        } else {
          setEndDate(nextStr);
        }
      }
    },
    [startDate, endDate]
  );

  const openDatePicker = (field: 'start' | 'end') => {
    Haptics.selectionAsync();
    const currentStr = field === 'start' ? startDate : endDate;
    const currentDate = parseYMD(currentStr);
    const minDate = field === 'end' ? parseYMD(startDate) : parseYMD(todayDate);

    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: currentDate,
        minimumDate: minDate,
        mode: 'date',
        onChange: (event, selected) => {
          if (event.type === 'set' && selected) {
            Haptics.selectionAsync();
            applyDateUpdate(field, formatYMD(selected));
          }
        },
      });
    } else {
      setIosPicker({ field, date: currentDate });
    }
  };

  const handleModeChange = (nextMode: PlannerMode) => {
    setMode(nextMode);
    if (activePreset === null) {
      return;
    }
    if (nextMode === 'attend') {
      if (!untilSafeResult.alreadySafe) {
        setStartDate(untilSafeResult.startDate);
        setEndDate(untilSafeResult.endDate);
      } else {
        setStartDate(presets.nextWeek.startDate);
        setEndDate(presets.nextWeek.endDate);
      }
    } else {
      setStartDate(presets.tomorrow.startDate);
      setEndDate(presets.tomorrow.endDate);
    }
  };

  const selectPreset = (presetKey: 'tomorrow' | 'weekend' | 'nextWeek' | 'untilSafe') => {
    Haptics.selectionAsync();
    if (presetKey === 'tomorrow') {
      setStartDate(presets.tomorrow.startDate);
      setEndDate(presets.tomorrow.endDate);
    } else if (presetKey === 'weekend') {
      setStartDate(presets.thisWeekend.startDate);
      setEndDate(presets.thisWeekend.endDate);
    } else if (presetKey === 'nextWeek') {
      setStartDate(presets.nextWeek.startDate);
      setEndDate(presets.nextWeek.endDate);
    } else {
      setStartDate(untilSafeResult.startDate);
      setEndDate(untilSafeResult.endDate);
    }
  };

  // Hero card atmosphere derived from projected pooled status
  const isHeroZero = plan.afterPooled.totalHeld === 0 || plan.afterPooled.statusTier === 'neutral';
  const heroTierMap = {
    neutral: {
      cardBg: colors.card,
      labelColor: colors.textMuted,
      subtitleColor: colors.textMuted,
      badgeBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
      badgeText: colors.textSecondary,
      badgeLabel: 'No Data',
    },
    safe: {
      cardBg: isDark ? '#0B2317' : '#EAF8F0',
      labelColor: isDark ? 'rgba(61, 220, 132, 0.85)' : '#0D8A33',
      subtitleColor: isDark ? 'rgba(167, 243, 208, 0.80)' : '#047857',
      badgeBg: isDark ? 'rgba(61, 220, 132, 0.15)' : 'rgba(13, 138, 51, 0.12)',
      badgeText: isDark ? '#3DDC84' : '#0D8A33',
      badgeLabel: 'Safe',
    },
    warning: {
      cardBg: isDark ? '#221607' : '#FEF9C3',
      labelColor: isDark ? 'rgba(255, 176, 32, 0.85)' : '#92400E',
      subtitleColor: isDark ? 'rgba(253, 230, 138, 0.80)' : '#92400E',
      badgeBg: isDark ? 'rgba(255, 176, 32, 0.18)' : 'rgba(178, 106, 0, 0.14)',
      badgeText: isDark ? '#FFB020' : '#92400E',
      badgeLabel: 'Near Target',
    },
    danger: {
      cardBg: isDark ? '#240B12' : '#FFE4E6',
      labelColor: isDark ? 'rgba(255, 107, 114, 0.85)' : '#D1323A',
      subtitleColor: isDark ? 'rgba(254, 205, 211, 0.80)' : '#9F1239',
      badgeBg: isDark ? 'rgba(255, 107, 114, 0.18)' : 'rgba(209, 50, 58, 0.14)',
      badgeText: isDark ? '#FF6B72' : '#D1323A',
      badgeLabel: 'Below Target',
    },
  };
  const activeHeroTier = isHeroZero
    ? heroTierMap.neutral
    : heroTierMap[plan.afterPooled.statusTier] || heroTierMap.safe;

  const firstPreviewImpact = orderedImpacts[0];
  const remainingImpacts = orderedImpacts.slice(1);
  const hasLockedContent = !showUnlockedRows && remainingImpacts.length > 0;

  const quickChips =
    mode === 'attend'
      ? ([
          { key: 'tomorrow', label: 'Tomorrow' },
          { key: 'nextWeek', label: 'Next week' },
          { key: 'untilSafe', label: 'Until safe' },
        ] as const)
      : ([
          { key: 'tomorrow', label: 'Tomorrow' },
          { key: 'weekend', label: 'This weekend' },
          { key: 'nextWeek', label: 'Next week' },
        ] as const);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
      {/* Header: Back + Attendance planner + Pro badge */}
      <View
        style={{ borderBottomColor: colors.divider }}
        className="flex-row items-center justify-between px-4 py-2.5 border-b"
      >
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => {
            Haptics.selectionAsync();
            router.back();
          }}
          className="flex-row items-center py-1 pr-3"
        >
          <ChevronLeftIcon size={18} color={colors.textSecondary} strokeWidth={2.4} />
          <Text
            style={[
              styles.sfText,
              {
                color: colors.text,
                fontFamily: fontFamilyNames.bold,
                letterSpacing: -0.3,
              },
            ]}
            className="text-[17px] font-bold ml-1.5"
          >
            Attendance planner
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            Haptics.selectionAsync();
            router.push({ pathname: '/paywall', params: { source: 'planner' } });
          }}
          style={{
            backgroundColor: isPro
              ? isDark ? 'rgba(61, 220, 132, 0.15)' : 'rgba(13, 138, 51, 0.12)'
              : isDark ? 'rgba(255, 176, 32, 0.16)' : 'rgba(217, 119, 6, 0.14)',
            borderRadius: 999,
            borderCurve: 'continuous',
          }}
          className="flex-row items-center px-3 py-1"
        >
          <ZapIcon
            size={12}
            color={
              isPro
                ? isDark ? '#3DDC84' : '#0D8A33'
                : isDark ? '#FFB020' : '#B26A00'
            }
          />
          <Text
            style={[
              styles.sfText,
              {
                color: isPro
                  ? isDark ? '#3DDC84' : '#0D8A33'
                  : isDark ? '#FFB020' : '#B26A00',
                fontFamily: fontFamilyNames.bold,
                letterSpacing: 0.3,
              },
            ]}
            className="text-[11px] font-bold ml-1 uppercase"
          >
            {isPro ? 'Pro Active' : 'Pro'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 32, paddingTop: 10 }}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Mode Switch (Canvas-level) & Unified Date Card */}
        <StaggerEntrance index={0}>
          <ModeSegmentedControl mode={mode} onChange={handleModeChange} />

          <View
            style={[
              styles.cardContainer,
              {
                borderRadius: 24,
                borderCurve: 'continuous',
                backgroundColor: colors.card,
                shadowColor: colors.cardShadow,
              },
            ]}
            className="px-4 py-3.5 mb-2"
          >
            {/* Unified Date Range Row */}
            <View className="flex-row items-center pb-3">
              <CalendarIcon size={16} color={colors.textMuted} strokeWidth={2} />
              <View className="flex-1 flex-row items-center justify-between ml-3">
                <PlannerTactileButton
                  onPress={() => openDatePicker('start')}
                  accessibilityLabel={`Start date: ${formatShortPlannerDate(startDate)}`}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  style={{ flexShrink: 1 }}
                  className="py-1 px-1"
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.sfText,
                      {
                        color: colors.text,
                        fontFamily: fontFamilyNames.bold,
                        letterSpacing: -0.25,
                      },
                    ]}
                    className="text-[15px]"
                  >
                    {formatShortPlannerDate(startDate)}
                  </Text>
                </PlannerTactileButton>

                <ArrowRightIcon size={14} color={colors.textDim} strokeWidth={2} />

                <PlannerTactileButton
                  onPress={() => openDatePicker('end')}
                  accessibilityLabel={`End date: ${formatShortPlannerDate(endDate)}`}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  style={{ flexShrink: 1 }}
                  className="py-1 px-1"
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.sfText,
                      {
                        color: colors.text,
                        fontFamily: fontFamilyNames.bold,
                        letterSpacing: -0.25,
                      },
                    ]}
                    className="text-[15px]"
                  >
                    {formatShortPlannerDate(endDate)}
                  </Text>
                </PlannerTactileButton>
              </View>
            </View>

            {/* Quiet Secondary Preset Chips */}
            <View
              style={{ borderTopColor: colors.divider }}
              className="flex-row items-center gap-2 pt-2.5 border-t"
            >
              {quickChips.map((chip) => {
                const active = activePreset === chip.key;
                const activeBg =
                  mode === 'attend'
                    ? isDark ? 'rgba(61, 220, 132, 0.16)' : 'rgba(13, 138, 51, 0.11)'
                    : isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.08)';
                const activeText =
                  mode === 'attend'
                    ? isDark ? '#3DDC84' : '#0D8A33'
                    : colors.text;

                return (
                  <View key={chip.key} className="flex-1">
                    <PlannerTactileButton
                      onPress={() => selectPreset(chip.key)}
                      accessibilityState={{ selected: active }}
                      style={{
                        borderRadius: 999,
                        borderCurve: 'continuous',
                        backgroundColor: active ? activeBg : 'transparent',
                      }}
                      className="py-1.5 px-2 items-center justify-center"
                    >
                      <Text
                        style={[
                          styles.sfText,
                          {
                            color: active ? activeText : colors.textMuted,
                            fontFamily: active
                              ? fontFamilyNames.bold
                              : fontFamilyNames.medium,
                            letterSpacing: -0.1,
                          },
                        ]}
                        className="text-[12px]"
                        numberOfLines={1}
                      >
                        {chip.label}
                      </Text>
                    </PlannerTactileButton>
                  </View>
                );
              })}
            </View>
          </View>
        </StaggerEntrance>

        {subjects.filter((s) => !s.archivedAt).length === 0 ? (
          /* Empty Subjects State */
          <View
            style={[
              styles.cardContainer,
              {
                borderRadius: 24,
                borderCurve: 'continuous',
                backgroundColor: colors.card,
                shadowColor: colors.cardShadow,
              },
            ]}
            className="p-6 my-3 items-center justify-center"
          >
            <View
              style={{
                backgroundColor: colors.actionBg,
                borderRadius: 20,
                borderCurve: 'continuous',
              }}
              className="w-12 h-12 items-center justify-center mb-3"
            >
              <SubjectsIcon size={24} color={colors.textMuted} />
            </View>
            <Text
              style={[
                styles.sfText,
                { color: colors.text, fontFamily: fontFamilyNames.bold },
              ]}
              className="text-[15px] text-center mb-1"
            >
              No subjects yet
            </Text>
            <Text
              style={[
                styles.sfText,
                { color: colors.textMuted, fontFamily: fontFamilyNames.regular },
              ]}
              className="text-[12px] text-center max-w-[240px]"
            >
              Add courses to simulate attendance.
            </Text>
          </View>
        ) : (
          <>
            {/* 2. Result Hero Card (Matches HeroAttendanceCard visual weight) */}
            <StaggerEntrance index={1}>
              <View
                style={[
                  styles.heroCardContainer,
                  {
                    borderRadius: 28,
                    borderCurve: 'continuous',
                    backgroundColor: activeHeroTier.cardBg,
                    shadowColor: colors.cardShadow,
                    borderWidth: 1,
                    borderColor: isHeroZero
                      ? isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)'
                      : 'transparent',
                  },
                ]}
                className="p-5 my-2"
              >
                <View className="flex-row items-center justify-between mb-2">
                  <Text
                    style={[
                      styles.sfText,
                      {
                        letterSpacing: 0.8,
                        color: activeHeroTier.labelColor,
                      },
                    ]}
                    className="text-[11px] font-semibold uppercase"
                  >
                    PROJECTED ATTENDANCE
                  </Text>
                  <View
                    style={{
                      borderRadius: 999,
                      borderCurve: 'continuous',
                      backgroundColor: activeHeroTier.badgeBg,
                    }}
                    className="px-3 py-1"
                  >
                    <Text
                      style={[
                        styles.sfText,
                        {
                          letterSpacing: -0.1,
                          color: activeHeroTier.badgeText,
                        },
                      ]}
                      className="text-xs font-bold"
                    >
                      {activeHeroTier.badgeLabel}
                    </Text>
                  </View>
                </View>

                {/* Primary 52px Hero Number + Current Baseline Comparison */}
                {isHeroZero ? (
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
                  <View className="flex-row items-center justify-between my-0.5">
                    <NumberFlow
                      value={plan.afterPooled.pooledPercentage}
                      suffix="%"
                      format={{ maximumFractionDigits: 1 }}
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

                    <View className="items-end">
                      <Text
                        style={[
                          styles.sfText,
                          {
                            color: activeHeroTier.labelColor,
                            letterSpacing: 0.5,
                          },
                        ]}
                        className="text-[10px] font-semibold uppercase mb-0.5"
                      >
                        Current
                      </Text>
                      <Text
                        style={[
                          styles.sfText,
                          {
                            color: isDark ? '#F5F5F7' : '#111114',
                            fontFamily: fontFamilyNames.bold,
                            fontVariant: ['tabular-nums'],
                            letterSpacing: -0.3,
                          },
                        ]}
                        className="text-[17px]"
                      >
                        {plan.beforePooled.totalHeld === 0
                          ? '—%'
                          : `${plan.beforePooled.pooledPercentage.toFixed(1)}%`}
                      </Text>
                      {plan.beforePooled.totalHeld > 0 && plan.pooledPctDelta !== 0 && (
                        <Text
                          style={[
                            styles.sfText,
                            {
                              color: activeHeroTier.badgeText,
                              fontFamily: fontFamilyNames.bold,
                              fontVariant: ['tabular-nums'],
                            },
                          ]}
                          className="text-[12px] mt-0.5"
                        >
                          {plan.pooledPctDelta > 0
                            ? `+${plan.pooledPctDelta.toFixed(1)}%`
                            : `${plan.pooledPctDelta.toFixed(1)}%`}
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                <ProgressBar
                  value={plan.afterPooled.pooledPercentage}
                  tier={plan.afterPooled.statusTier}
                  isZeroState={isHeroZero}
                  target={plan.afterPooled.globalTarget}
                  showNotch={true}
                  notchValue={plan.afterPooled.globalTarget}
                  height={10}
                  className="my-3"
                />

                <Text
                  style={[
                    styles.sfText,
                    { letterSpacing: -0.1, color: activeHeroTier.subtitleColor },
                  ]}
                  className="text-[13px] font-medium"
                >
                  {isHeroZero
                    ? `Target ${plan.afterPooled.globalTarget}% · No classes recorded yet`
                    : mode === 'attend' &&
                      activePreset === 'untilSafe' &&
                      untilSafeResult.alreadySafe
                    ? 'Already safe · All subjects meet target'
                    : mode === 'attend' &&
                      activePreset === 'untilSafe' &&
                      !untilSafeResult.reached
                    ? untilSafeResult.classesNeeded === 0
                      ? 'No weekly slots to project recovery'
                      : 'Target unreachable within 180 days'
                    : plan.totalSimulatedClasses === 0
                    ? `No classes in range${
                        plan.holidayDaysExcluded > 0
                          ? ` · ${plan.holidayDaysExcluded} holiday excluded`
                          : ''
                      }`
                    : `${plan.totalSimulatedClasses} class${
                        plan.totalSimulatedClasses === 1 ? '' : 'es'
                      } ${mode === 'attend' ? 'attended' : 'skipped'} · ${
                        plan.afterPooled.subjectsBelowTarget === 0
                          ? 'All subjects safe'
                          : `${plan.afterPooled.subjectsBelowTarget} below ${plan.afterPooled.globalTarget}%`
                      }${
                        plan.holidayDaysExcluded > 0
                          ? ` · ${plan.holidayDaysExcluded} holiday excluded`
                          : ''
                      }`}
                </Text>
              </View>
            </StaggerEntrance>

            {/* 3. By-Subject Breakdown Card (First row always visible; rest locked for Free) */}
            <StaggerEntrance index={2}>
              <View
                style={[
                  styles.cardContainer,
                  {
                    borderRadius: 28,
                    borderCurve: 'continuous',
                    backgroundColor: colors.card,
                    shadowColor: colors.cardShadow,
                  },
                ]}
                className="p-5 my-2"
              >
                <Text
                  style={[
                    styles.sfText,
                    {
                      color: colors.text,
                      fontFamily: fontFamilyNames.bold,
                      letterSpacing: -0.4,
                    },
                  ]}
                  className="text-[19px] mb-1"
                >
                  Impact by subject
                </Text>

                {firstPreviewImpact && (
                  <ImpactSubjectRow
                    impact={firstPreviewImpact}
                    mode={mode}
                    isFocused={params.subjectId === firstPreviewImpact.subject.id}
                    isLast={showUnlockedRows ? remainingImpacts.length === 0 : !hasLockedContent}
                    onPress={() => {
                      Haptics.selectionAsync();
                      router.push({
                        pathname: '/stats/[id]',
                        params: { id: firstPreviewImpact.subject.id },
                      });
                    }}
                  />
                )}

                {showUnlockedRows &&
                  remainingImpacts.map((impact, idx) => (
                    <UnlockedRowReveal
                      key={impact.subject.id}
                      index={idx}
                      animate={revealProCascade}
                    >
                      <ImpactSubjectRow
                        impact={impact}
                        mode={mode}
                        isFocused={params.subjectId === impact.subject.id}
                        isLast={idx === remainingImpacts.length - 1}
                        onPress={() => {
                          Haptics.selectionAsync();
                          router.push({
                            pathname: '/stats/[id]',
                            params: { id: impact.subject.id },
                          });
                        }}
                      />
                    </UnlockedRowReveal>
                  ))}
              </View>
            </StaggerEntrance>

            {/* 4. Free Preview Gate for remaining subjects */}
            {hasLockedContent && (
              <Animated.View exiting={FadeOut.duration(180)}>
                <StaggerEntrance index={3}>
                  <View
                    style={[
                      styles.cardContainer,
                      {
                        borderRadius: 28,
                        borderCurve: 'continuous',
                        backgroundColor: colors.card,
                        shadowColor: colors.cardShadow,
                        overflow: 'hidden',
                        position: 'relative',
                        minHeight: 175,
                      },
                    ]}
                    className="my-2"
                  >
                  {/* Teaser skeleton under blur */}
                  <View className="p-5 opacity-45" pointerEvents="none">
                    {remainingImpacts.slice(0, 2).map((item) => (
                      <View key={item.subject.id} className="mb-3.5">
                        <View className="flex-row items-center justify-between mb-1.5">
                          <Text
                            style={[
                              styles.sfText,
                              { color: colors.text, fontFamily: fontFamilyNames.semiBold },
                            ]}
                            className="text-[14px]"
                          >
                            {item.subject.name}
                          </Text>
                          <Text
                            style={[
                              styles.sfText,
                              { color: colors.textMuted, fontFamily: fontFamilyNames.bold },
                            ]}
                            className="text-[13px]"
                          >
                            {item.before.percentage.toFixed(1)}% → {item.after.percentage.toFixed(1)}%
                          </Text>
                        </View>
                        <ProgressBar
                          value={item.after.percentage}
                          target={item.after.effectiveTarget}
                          height={5}
                        />
                      </View>
                    ))}
                  </View>

                  {/* Static Blur Overlay (never animate BlurView intensity on Android) */}
                  <BlurView
                    intensity={Platform.OS === 'ios' ? 28 : 18}
                    tint={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                  />
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(27, 28, 33, 0.72)'
                          : 'rgba(251, 251, 253, 0.76)',
                      },
                    ]}
                    className="items-center justify-center p-5"
                  >
                    <View
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(255, 176, 32, 0.16)'
                          : 'rgba(217, 119, 6, 0.14)',
                        borderRadius: 16,
                        borderCurve: 'continuous',
                      }}
                      className="w-10 h-10 items-center justify-center mb-2.5"
                    >
                      <LockIcon
                        size={18}
                        color={isDark ? '#FFB020' : '#B26A00'}
                        strokeWidth={2.2}
                      />
                    </View>
                    <Text
                      style={[
                        styles.sfText,
                        {
                          color: colors.text,
                          fontFamily: fontFamilyNames.bold,
                          letterSpacing: -0.2,
                        },
                      ]}
                      className="text-[15px] text-center mb-3.5"
                    >
                      Unlock {remainingImpacts.length} more subject
                      {remainingImpacts.length === 1 ? '' : 's'}
                    </Text>

                    <PlannerTactileButton
                      onPress={() => {
                        Haptics.selectionAsync();
                        router.push({ pathname: '/paywall', params: { source: 'planner' } });
                      }}
                      style={{
                        backgroundColor: '#3DDC84',
                        borderRadius: 999,
                        borderCurve: 'continuous',
                      }}
                      className="px-6 py-2.5 flex-row items-center justify-center"
                    >
                      <ZapIcon size={14} color="#06210F" />
                      <Text
                        style={[
                          styles.sfText,
                          { color: '#06210F', fontFamily: fontFamilyNames.bold },
                        ]}
                        className="text-[13px] ml-1.5"
                      >
                        Unlock Pro
                      </Text>
                    </PlannerTactileButton>
                  </View>
                  </View>
                </StaggerEntrance>
              </Animated.View>
            )}
          </>
        )}
      </ScrollView>

      {/* iOS Native Date Picker Sheet */}
      {Platform.OS === 'ios' && iosPicker && (
        <Modal transparent animationType="fade" visible>
          <View
            style={{
              flex: 1,
              backgroundColor: 'rgba(0,0,0,0.5)',
              justifyContent: 'flex-end',
            }}
          >
            <View
              style={{
                backgroundColor: colors.card,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                padding: 20,
                paddingBottom: 34,
              }}
            >
              <View className="flex-row items-center justify-between mb-3">
                <Text
                  style={[
                    styles.sfText,
                    { color: colors.text, fontFamily: fontFamilyNames.bold },
                  ]}
                  className="text-base font-bold"
                >
                  {iosPicker.field === 'start' ? 'Start Date' : 'End Date'}
                </Text>
                <TouchableOpacity
                  onPress={() => setIosPicker(null)}
                  className="px-4 py-1.5 rounded-full bg-[#00BF63]"
                >
                  <Text
                    style={{ fontFamily: fontFamilyNames.bold }}
                    className="text-xs font-bold text-[#06210F]"
                  >
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
              <RNDateTimePicker
                value={iosPicker.date}
                mode="date"
                display="inline"
                minimumDate={iosPicker.field === 'end' ? parseYMD(startDate) : parseYMD(todayDate)}
                themeVariant={isDark ? 'dark' : 'light'}
                onChange={(_, selected) => {
                  if (selected) {
                    setIosPicker((prev) =>
                      prev ? { ...prev, date: selected } : null
                    );
                    applyDateUpdate(iosPicker.field, formatYMD(selected));
                  }
                }}
              />
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCardContainer: {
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
  cardContainer: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 3,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
    includeFontPadding: false,
  },
});
