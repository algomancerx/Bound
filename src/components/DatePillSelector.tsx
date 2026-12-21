import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Platform,
  StyleSheet,
  LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Haptics } from '../utils/haptics';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { useTheme } from '../utils/theme';
import {
  getTodayDateString,
  getMondayOfDate,
  getWeekDates,
  dateStringToEpochDays,
  epochDaysToDateString,
  weekdayFromEpochDays,
  formatCardDate,
  formatWeekRangeLabel,
  WEEKDAY_INITIALS,
  isSlotEffectiveOnDate,
  isSubjectActiveOnDate,
} from '../domain/attendance';
import { Session, ScheduleSlot, Subject, Holiday } from '../types';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const WEEK_SETTLE_SPRING = { duration: 240, dampingRatio: 0.92 };
const SWIPE_DISTANCE_THRESHOLD = 48;
const SWIPE_VELOCITY_THRESHOLD = 420;

type DayDotKind =
  | 'green'
  | 'amber'
  | 'red'
  | 'partial'
  | 'partial-red'
  | 'unmarked'
  | 'holiday'
  | 'cancelled'
  | null;

interface DayMeta {
  dot: DayDotKind;
  unmarkedCount: number;
  isHoliday: boolean;
}

interface DatePillSelectorProps {
  selectedDate: string; // YYYY-MM-DD
  todayDate?: string;
  onSelectDate: (dateStr: string) => void;
  sessions?: Session[];
  scheduleSlots?: ScheduleSlot[];
  subjects?: Subject[];
  holidays?: Holiday[];
}

interface TactileIconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  reducedMotion: boolean;
  style?: any;
  hitSlop?: any;
  children: React.ReactNode;
}

const TactilePressable: React.FC<TactileIconButtonProps> = ({
  onPress,
  accessibilityLabel,
  reducedMotion,
  style,
  hitSlop,
  children,
}) => {
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={hitSlop}
        pressRetentionOffset={8}
        onPressIn={() => {
          if (reducedMotion) return;
          scale.set(withTiming(0.94, { duration: 100, easing: EASE_OUT }));
        }}
        onPressOut={() => {
          if (reducedMotion) return;
          scale.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
        }}
        onPress={onPress}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
};

interface DayCellProps {
  dateStr: string;
  weekdayLabel: string;
  isSelected: boolean;
  isCurrentToday: boolean;
  isSunday: boolean;
  meta: DayMeta;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
  reducedMotion: boolean;
  onPress: () => void;
}

const DayCell: React.FC<DayCellProps> = ({
  dateStr,
  weekdayLabel,
  isSelected,
  isCurrentToday,
  isSunday,
  meta,
  colors,
  isDark,
  reducedMotion,
  onPress,
}) => {
  const scale = useSharedValue(1);
  const dayNum = Number(dateStr.slice(8, 10));
  const dotKind = meta.dot;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const textColor = isSelected
    ? '#F5F5F7'
    : isCurrentToday
    ? isDark
      ? colors.statusSafe
      : '#0A7029'
    : isSunday
    ? colors.textMuted
    : colors.textSecondary;

  const weekdayColor = isSelected
    ? 'rgba(245, 245, 247, 0.78)'
    : isCurrentToday
    ? isDark
      ? colors.statusSafe
      : '#0A7029'
    : colors.textMuted;

  const dotDescription =
    dotKind === 'unmarked'
      ? `, ${meta.unmarkedCount} unmarked ${meta.unmarkedCount === 1 ? 'class' : 'classes'}`
      : dotKind === 'partial'
      ? `, partially marked, ${meta.unmarkedCount} unmarked`
      : dotKind === 'partial-red'
      ? `, missed classes and ${meta.unmarkedCount} unmarked`
      : dotKind === 'holiday'
      ? ', holiday'
      : dotKind === 'cancelled'
      ? ', all classes cancelled'
      : dotKind === 'red'
      ? ', missed classes'
      : dotKind === 'amber'
      ? ', mixed attendance'
      : dotKind === 'green'
      ? ', all present'
      : '';

  // Selected pill is always dark (#111114 in light mode, elevated slate in dark mode),
  // so indicators inside the pill always use high-contrast bright tokens.
  const dotColor = (kind: 'green' | 'amber' | 'red') => {
    if (isSelected) {
      return kind === 'red'
        ? '#FF7A80'
        : kind === 'amber'
        ? '#FFB020'
        : '#3DDC84';
    }
    return kind === 'red'
      ? colors.statusDanger
      : kind === 'amber'
      ? colors.statusWarning
      : isDark
      ? colors.statusSafe
      : '#0A7029';
  };

  const holidayLabel = meta.isHoliday && dotKind !== 'holiday' ? ', holiday' : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatCardDate(dateStr)}${isCurrentToday ? ', today' : ''}${holidayLabel}${dotDescription}${isSelected ? ', selected' : ''}`}
      accessibilityState={{ selected: isSelected }}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      pressRetentionOffset={8}
      onPressIn={() => {
        if (reducedMotion) return;
        scale.set(withTiming(0.95, { duration: 100, easing: EASE_OUT }));
      }}
      onPressOut={() => {
        if (reducedMotion) return;
        scale.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
      }}
      onPress={onPress}
      style={styles.dayCellPressable}
    >
      <Animated.View style={[styles.dayCellInner, animStyle]}>
        <Text maxFontSizeMultiplier={1.25} style={[styles.weekdayText, { color: weekdayColor }]}>
          {weekdayLabel}
        </Text>

        <Text
          maxFontSizeMultiplier={1.25}
          style={[
            styles.dateText,
            {
              color: textColor,
              fontVariant: ['tabular-nums'],
              marginTop: 2,
            },
          ]}
          className="text-[14px] font-bold"
        >
          {dayNum}
        </Text>

        {/* Distinct indicator shapes:
            - Solid dot: complete day (green/amber/red)
            - Hollow ring: unmarked classes remain (neutral, or amber/red if partial)
            - Horizontal bar: holiday (longer amber bar) or all-cancelled (short muted bar) */}
        <View style={styles.indicatorSlot}>
          {dotKind === 'unmarked' || dotKind === 'partial' || dotKind === 'partial-red' ? (
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                borderWidth: 1.5,
                borderColor:
                  dotKind === 'partial-red'
                    ? dotColor('red')
                    : dotKind === 'partial'
                    ? dotColor('amber')
                    : isSelected
                    ? '#F5F5F7'
                    : colors.textMuted,
              }}
            />
          ) : dotKind === 'holiday' ? (
            <View
              style={{
                width: 9,
                height: 2.5,
                borderRadius: 1.25,
                backgroundColor: isSelected
                  ? '#FFB020'
                  : isDark
                  ? colors.statusWarning
                  : '#92400E',
              }}
            />
          ) : dotKind === 'cancelled' ? (
            <View
              style={{
                width: 6,
                height: 2,
                borderRadius: 1,
                backgroundColor: isSelected
                  ? 'rgba(245, 245, 247, 0.65)'
                  : colors.textMuted,
              }}
            />
          ) : dotKind ? (
            <View
              style={{
                width: 5.5,
                height: 5.5,
                borderRadius: 2.75,
                backgroundColor: dotColor(dotKind),
              }}
            />
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
};

export const DatePillSelector: React.FC<DatePillSelectorProps> = ({
  selectedDate,
  todayDate = getTodayDateString(),
  onSelectDate,
  sessions = [],
  scheduleSlots = [],
  subjects = [],
  holidays = [],
}) => {
  const { colors, radii, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const isToday = selectedDate === todayDate;
  const isViewingPast = selectedDate < todayDate;

  const [weekMonday, setWeekMonday] = useState(() => getMondayOfDate(selectedDate));
  const [rowWidth, setRowWidth] = useState(0);

  const dragX = useSharedValue(0);
  const stripOpacity = useSharedValue(1);
  const pillX = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const pillHasPosition = useSharedValue(false);
  const didStepInGesture = useSharedValue(false);

  useEffect(() => {
    const targetMon = getMondayOfDate(selectedDate);
    setWeekMonday((prev) => (prev === targetMon ? prev : targetMon));
  }, [selectedDate]);

  const weekDates = useMemo(() => getWeekDates(weekMonday), [weekMonday]);
  const headerLabel = useMemo(
    () => formatWeekRangeLabel(weekDates[0], weekDates[6], todayDate),
    [weekDates, todayDate]
  );
  const holidaySet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const { dayMetaMap, weekUnmarkedClasses } = useMemo(() => {
    const map = new Map<string, DayMeta>();
    const sessionsByDate = new Map<string, Session[]>();
    for (const s of sessions) {
      if (!sessionsByDate.has(s.date)) {
        sessionsByDate.set(s.date, []);
      }
      sessionsByDate.get(s.date)!.push(s);
    }

    const activeSubjectsMap = new Map(
      subjects.filter((s) => !s.archivedAt).map((s) => [s.id, s])
    );

    let totalUnmarkedClasses = 0;

    for (const dateStr of weekDates) {
      const dayList = sessionsByDate.get(dateStr) || [];
      const held = dayList.filter((s) => s.status === 'present' || s.status === 'absent');
      const cancelled = dayList.filter((s) => s.status === 'cancelled');
      const isHoliday = holidaySet.has(dateStr);

      if (isHoliday && held.length === 0) {
        map.set(dateStr, { dot: 'holiday', unmarkedCount: 0, isHoliday: true });
        continue;
      }

      // Count unmarked persisted sessions + any unpersisted active slots on past/today dates
      let unmarkedCount = isHoliday ? 0 : dayList.filter((s) => s.status === null).length;
      if (!isHoliday && dateStr <= todayDate && scheduleSlots.length > 0 && activeSubjectsMap.size > 0) {
        const weekday = weekdayFromEpochDays(dateStringToEpochDays(dateStr));
        const persistedSlotIds = new Set(
          dayList.map((s) => s.slotId).filter((id): id is string => id !== null)
        );
        for (const slot of scheduleSlots) {
          const sub = activeSubjectsMap.get(slot.subjectId);
          if (!sub) continue;
          if (
            slot.weekday === weekday &&
            isSlotEffectiveOnDate(slot, dateStr) &&
            isSubjectActiveOnDate(sub, dateStr) &&
            !persistedSlotIds.has(slot.id)
          ) {
            unmarkedCount++;
          }
        }
      }

      if (!isHoliday && dateStr <= todayDate && unmarkedCount > 0) {
        totalUnmarkedClasses += unmarkedCount;
        if (held.some((s) => s.status === 'absent')) {
          map.set(dateStr, { dot: 'partial-red', unmarkedCount, isHoliday: false });
        } else if (held.length > 0) {
          map.set(dateStr, { dot: 'partial', unmarkedCount, isHoliday: false });
        } else {
          map.set(dateStr, { dot: 'unmarked', unmarkedCount, isHoliday: false });
        }
        continue;
      }

      if (held.length > 0) {
        const hasAbsent = held.some((s) => s.status === 'absent');
        const hasPresent = held.some((s) => s.status === 'present');
        if (hasAbsent && hasPresent) {
          map.set(dateStr, { dot: 'amber', unmarkedCount: 0, isHoliday });
        } else if (hasAbsent) {
          map.set(dateStr, { dot: 'red', unmarkedCount: 0, isHoliday });
        } else {
          map.set(dateStr, { dot: 'green', unmarkedCount: 0, isHoliday });
        }
        continue;
      }

      if (cancelled.length > 0 && unmarkedCount === 0) {
        map.set(dateStr, { dot: 'cancelled', unmarkedCount: 0, isHoliday });
        continue;
      }

      map.set(dateStr, { dot: null, unmarkedCount: 0, isHoliday });
    }

    return { dayMetaMap: map, weekUnmarkedClasses: totalUnmarkedClasses };
  }, [weekDates, sessions, scheduleSlots, subjects, holidaySet, todayDate]);

  const selectedIndex = weekDates.indexOf(selectedDate);
  const cellWidth = rowWidth > 0 ? rowWidth / 7 : 0;

  useEffect(() => {
    if (cellWidth <= 0) return;
    if (selectedIndex < 0) {
      pillOpacity.set(
        shouldReduceMotion ? 0 : withTiming(0, { duration: 140, easing: EASE_OUT })
      );
      pillHasPosition.set(false);
      return;
    }

    const targetX = selectedIndex * cellWidth;
    if (!pillHasPosition.get() || shouldReduceMotion) {
      pillX.set(targetX);
      pillHasPosition.set(true);
    } else {
      pillX.set(withTiming(targetX, { duration: 180, easing: EASE_OUT }));
    }
    pillOpacity.set(
      shouldReduceMotion ? 1 : withTiming(1, { duration: 140, easing: EASE_OUT })
    );
  }, [selectedIndex, cellWidth, shouldReduceMotion, pillX, pillOpacity, pillHasPosition]);

  const commitWeekStep = useCallback(
    (deltaWeeks: number) => {
      Haptics.selectionAsync();
      setWeekMonday((prev) =>
        epochDaysToDateString(dateStringToEpochDays(prev) + deltaWeeks * 7)
      );

      if (shouldReduceMotion) {
        dragX.set(0);
        stripOpacity.set(0.55);
        stripOpacity.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
        return;
      }

      dragX.set(deltaWeeks > 0 ? 22 : -22);
      stripOpacity.set(0.45);
      dragX.set(withSpring(0, WEEK_SETTLE_SPRING));
      stripOpacity.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
    },
    [shouldReduceMotion, dragX, stripOpacity]
  );

  const handleJumpToday = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const todayMon = getMondayOfDate(todayDate);
    if (todayMon !== weekMonday) {
      const dir = todayMon > weekMonday ? 1 : -1;
      setWeekMonday(todayMon);
      if (!shouldReduceMotion) {
        dragX.set(dir * 22);
        stripOpacity.set(0.45);
        dragX.set(withSpring(0, WEEK_SETTLE_SPRING));
        stripOpacity.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
      }
    }
    onSelectDate(todayDate);
  }, [todayDate, weekMonday, onSelectDate, shouldReduceMotion, dragX, stripOpacity]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-10, 10])
        .onStart(() => {
          didStepInGesture.set(false);
        })
        .onUpdate((e) => {
          if (shouldReduceMotion) return;
          dragX.set(e.translationX * 0.6);
        })
        .onEnd((e) => {
          const shouldStep =
            Math.abs(e.translationX) > SWIPE_DISTANCE_THRESHOLD ||
            Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

          if (shouldStep) {
            didStepInGesture.set(true);
            const delta = e.translationX < 0 ? 1 : -1;
            scheduleOnRN(commitWeekStep, delta);
          } else if (!shouldReduceMotion) {
            dragX.set(
              withSpring(0, {
                ...WEEK_SETTLE_SPRING,
                velocity: e.velocityX,
              })
            );
          }
        })
        .onFinalize(() => {
          if (!didStepInGesture.get() && !shouldReduceMotion) {
            dragX.set(withSpring(0, WEEK_SETTLE_SPRING));
          }
        }),
    [shouldReduceMotion, dragX, didStepInGesture, commitWeekStep]
  );

  const stripAnimStyle = useAnimatedStyle(() => ({
    opacity: stripOpacity.get(),
    transform: [{ translateX: dragX.get() }],
  }));

  const pillAnimStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.get(),
    transform: [{ translateX: pillX.get() }],
  }));

  const handleRowLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - rowWidth) > 0.5) {
      setRowWidth(w);
    }
  };

  const selectedPillBg = isDark ? 'rgba(255, 255, 255, 0.14)' : '#111114';

  return (
    <View
      style={[
        styles.stripCard,
        {
          borderRadius: radii.card,
          borderCurve: 'continuous',
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          borderWidth: 1,
          shadowColor: colors.cardShadow,
          shadowOpacity: isDark ? 0.24 : 0.08,
          elevation: isDark ? 3 : 2,
        },
      ]}
      className="mx-4 mt-1 mb-1 px-3 pt-2.5 pb-2"
    >
      {/* Header Row: Month + quiet unmarked count | Today escape + non-overlapping 44pt arrows */}
      <View className="flex-row items-center justify-between px-1 mb-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0 pr-2">
          <Text
            maxFontSizeMultiplier={1.25}
            numberOfLines={1}
            style={[styles.dateText, { color: colors.text, letterSpacing: -0.2 }]}
            className="text-[13px] font-bold"
          >
            {headerLabel}
          </Text>
          {weekUnmarkedClasses > 0 && (
            <View
              style={{
                backgroundColor: colors.actionBg,
                borderRadius: 999,
              }}
              className="flex-row items-center px-2 py-0.5 gap-1"
            >
              <View
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 2.5,
                  borderWidth: 1.3,
                  borderColor: colors.textSecondary,
                }}
              />
              <Text
                maxFontSizeMultiplier={1.2}
                style={[styles.weekdayText, { color: colors.textSecondary }]}
              >
                {weekUnmarkedClasses} unmarked
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-center" style={{ gap: 12 }}>
          {!isToday && (
            <TactilePressable
              accessibilityLabel="Jump to today"
              reducedMotion={shouldReduceMotion}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              onPress={handleJumpToday}
              style={{
                backgroundColor: colors.actionBg,
                borderRadius: 999,
                minHeight: 28,
                paddingHorizontal: 10,
                justifyContent: 'center',
                alignItems: 'center',
                flexDirection: 'row',
                gap: 2,
              }}
            >
              {!isViewingPast && (
                <ChevronLeftIcon size={11} color={colors.text} strokeWidth={2.6} />
              )}
              <Text
                maxFontSizeMultiplier={1.2}
                style={[styles.dateText, { color: colors.text, fontSize: 11 }]}
              >
                Today
              </Text>
              {isViewingPast && (
                <ChevronRightIcon size={11} color={colors.text} strokeWidth={2.6} />
              )}
            </TactilePressable>
          )}

          <TactilePressable
            accessibilityLabel="Previous week"
            reducedMotion={shouldReduceMotion}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={() => commitWeekStep(-1)}
            style={{
              backgroundColor: colors.actionBg,
              borderRadius: 999,
              width: 32,
              height: 32,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronLeftIcon size={14} color={colors.textSecondary} strokeWidth={2.4} />
          </TactilePressable>

          <TactilePressable
            accessibilityLabel="Next week"
            reducedMotion={shouldReduceMotion}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={() => commitWeekStep(1)}
            style={{
              backgroundColor: colors.actionBg,
              borderRadius: 999,
              width: 32,
              height: 32,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronRightIcon size={14} color={colors.textSecondary} strokeWidth={2.4} />
          </TactilePressable>
        </View>
      </View>

      {/* Swipeable 7-Day Interactive Strip with UI-thread sliding active pill */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          onLayout={handleRowLayout}
          style={[styles.daysRow, stripAnimStyle]}
        >
          {cellWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePillContainer,
                { width: cellWidth },
                pillAnimStyle,
              ]}
            >
              <View
                style={[
                  styles.activePill,
                  { backgroundColor: selectedPillBg },
                ]}
              />
            </Animated.View>
          )}

          {weekDates.map((dateStr, idx) => (
            <DayCell
              key={dateStr}
              dateStr={dateStr}
              weekdayLabel={WEEKDAY_INITIALS[idx]}
              isSelected={dateStr === selectedDate}
              isCurrentToday={dateStr === todayDate}
              isSunday={idx === 6}
              meta={
                dayMetaMap.get(dateStr) ?? {
                  dot: null,
                  unmarkedCount: 0,
                  isHoliday: false,
                }
              }
              colors={colors}
              isDark={isDark}
              reducedMotion={shouldReduceMotion}
              onPress={() => {
                if (dateStr !== selectedDate) {
                  Haptics.selectionAsync();
                  onSelectDate(dateStr);
                }
              }}
            />
          ))}
        </Animated.View>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  stripCard: {
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    overflow: 'hidden',
  },
  daysRow: {
    flexDirection: 'row',
    position: 'relative',
  },
  activePillContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activePill: {
    width: '88%',
    height: '100%',
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  dayCellPressable: {
    flex: 1,
    alignItems: 'center',
  },
  dayCellInner: {
    paddingVertical: 6,
    width: '100%',
    alignItems: 'center',
  },
  indicatorSlot: {
    height: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2.5,
  },
  weekdayText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_600SemiBold',
      default: undefined,
    }),
    fontSize: 10.5,
    fontWeight: '600',
    includeFontPadding: false,
  },
  dateText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_700Bold',
      default: undefined,
    }),
    includeFontPadding: false,
  },
});