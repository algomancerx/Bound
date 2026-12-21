import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Platform,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  Easing as ReanimatedEasing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Haptics } from '../utils/haptics';
import { Session, Subject, ScheduleSlot, Holiday, AttendanceStatus } from '../types';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
} from './icons';
import { useTheme } from '../utils/theme';
import { fontFamilyNames } from '../utils/typography';
import { SegmentedControl } from './SegmentedControl';
import { DayLogSheet } from './DayLogSheet';

const EMIL_EASE_OUT = ReanimatedEasing.bezier(0.23, 1, 0.32, 1);
const CALENDAR_SETTLE_SPRING = { duration: 240, dampingRatio: 0.92 };
const SWIPE_DISTANCE_THRESHOLD = 48;
const SWIPE_VELOCITY_THRESHOLD = 420;
import {
  isSlotEffectiveOnDate,
  isSubjectActiveOnDate,
  getMondayOfDate,
  getWeekDates,
  formatCardDate,
  getTodayDateString,
  formatTime12h,
  dateStringToEpochDays,
  epochDaysToDateString,
  SHORT_MONTHS,
  WEEKDAY_INITIALS,
  formatWeekRangeLabel,
} from '../domain/attendance';

function getNextStatus(current: AttendanceStatus): AttendanceStatus {
  if (current === null) return 'present';
  if (current === 'present') return 'absent';
  if (current === 'absent') return 'cancelled';
  return null;
}

interface CalendarCardProps {
  selectedDate: string; // YYYY-MM-DD
  sessions: Session[];
  subjects?: Subject[];
  scheduleSlots?: ScheduleSlot[];
  holidays?: Holiday[];
  getSessionsForDate?: (dateStr: string) => Session[];
  onSelectDate: (dateStr: string) => void;
  viewMode: 'month' | 'week';
  onViewModeChange?: (mode: 'month' | 'week') => void;
  todayDate?: string;
  onMarkSession?: (session: Session, nextStatus: AttendanceStatus) => void;
  onBatchMarkDay?: (dateStr: string) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAYS = WEEKDAY_INITIALS;

/**
 * Summarizes attendance status for a day's classes
 */
function getDaySummary(daySessions: Session[]): {
  text: string;
  type: 'present' | 'absent' | 'mixed' | 'neutral';
} | null {
  if (daySessions.length === 0) return null;
  const presentCount = daySessions.filter((s) => s.status === 'present').length;
  const absentCount = daySessions.filter((s) => s.status === 'absent').length;
  const cancelledCount = daySessions.filter((s) => s.status === 'cancelled').length;
  const total = daySessions.length;

  if (presentCount === total) {
    return { text: `${total} Present`, type: 'present' };
  }
  if (absentCount === total) {
    return { text: `${total} Absent`, type: 'absent' };
  }
  if (presentCount > 0 && absentCount > 0) {
    return { text: `${presentCount} Present · ${absentCount} Absent`, type: 'mixed' };
  }
  if (presentCount > 0) {
    return { text: `${presentCount}/${total} Present`, type: 'present' };
  }
  if (absentCount > 0) {
    return { text: `${absentCount}/${total} Absent`, type: 'absent' };
  }
  if (cancelledCount === total) {
    return { text: `${total} Cancelled`, type: 'neutral' };
  }
  return {
    text: `${total} ${total === 1 ? 'class' : 'classes'}`,
    type: 'neutral',
  };
}

/**
 * Tactile spring press chevron for navigation
 */
const TactileChevronButton: React.FC<{
  onPress: () => void;
  accessibilityLabel?: string;
  children: React.ReactNode;
}> = ({ onPress, accessibilityLabel, children }) => {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.timing(scale, {
      toValue: 0.96,
      duration: 80,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      damping: 16,
      stiffness: 320,
      mass: 0.5,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={onPress}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        className="p-1.5 items-center justify-center"
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

export const CalendarCard: React.FC<CalendarCardProps> = ({
  selectedDate,
  sessions,
  subjects = [],
  scheduleSlots = [],
  holidays = [],
  getSessionsForDate,
  onSelectDate,
  viewMode,
  onViewModeChange,
  todayDate = getTodayDateString(),
  onMarkSession,
  onBatchMarkDay,
}) => {
  const { colors, isDark } = useTheme();

  // Day lecture log sheet state for month view
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Month navigation state (combined so rapid Dec <-> Jan steps never desync)
  const [monthCursor, setMonthCursor] = useState(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return {
      year: y || new Date().getFullYear(),
      month: (m || new Date().getMonth() + 1) - 1, // 0-indexed
    };
  });
  const currentYear = monthCursor.year;
  const currentMonth = monthCursor.month;

  // Week navigation state
  const [currentWeekMonday, setCurrentWeekMonday] = useState(() =>
    getMondayOfDate(selectedDate)
  );

  // Single-accordion expanded date for week view (only one day card open at a time)
  const [expandedDate, setExpandedDate] = useState<string | null>(selectedDate);
  const lastInternalSelectRef = useRef<string | null>(null);

  // Sync state when selectedDate changes externally
  useEffect(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    if (y && m) {
      setMonthCursor({ year: y, month: m - 1 });
    }
    const mon = getMondayOfDate(selectedDate);
    setCurrentWeekMonday(mon);
    if (lastInternalSelectRef.current === selectedDate) {
      lastInternalSelectRef.current = null;
      return;
    }
    setExpandedDate(selectedDate);
  }, [selectedDate]);

  // Keep only the selected date expanded when switching to week view or changing week
  useEffect(() => {
    if (viewMode === 'week') {
      const dates = getWeekDates(currentWeekMonday);
      setExpandedDate(dates.includes(selectedDate) ? selectedDate : null);
    }
  }, [viewMode, currentWeekMonday]);

  // Pre-generate sessions for the active week in SQLite if handler exists
  useEffect(() => {
    if (viewMode === 'week' && getSessionsForDate) {
      const dates = getWeekDates(currentWeekMonday);
      dates.forEach((d) => {
        getSessionsForDate(d);
      });
    }
  }, [currentWeekMonday, viewMode, getSessionsForDate]);

  // Reduced motion support + UI-thread Reanimated transitions (parity with DatePillSelector)
  const shouldReduceMotion = useReducedMotion() ?? false;

  const monthDragX = useSharedValue(0);
  const monthOpacity = useSharedValue(1);
  const monthDidStep = useSharedValue(false);

  const weekDragX = useSharedValue(0);
  const weekOpacity = useSharedValue(1);
  const weekDidStep = useSharedValue(false);

  const commitMonthStep = useCallback(
    (deltaMonths: number) => {
      Haptics.selectionAsync();
      setMonthCursor((prev) => {
        const nextTotal = prev.year * 12 + prev.month + deltaMonths;
        return {
          year: Math.floor(nextTotal / 12),
          month: ((nextTotal % 12) + 12) % 12,
        };
      });

      if (shouldReduceMotion) {
        monthDragX.set(0);
        monthOpacity.set(0.55);
        monthOpacity.set(withTiming(1, { duration: 140, easing: EMIL_EASE_OUT }));
        return;
      }

      monthDragX.set(deltaMonths > 0 ? 22 : -22);
      monthOpacity.set(0.45);
      monthDragX.set(withSpring(0, CALENDAR_SETTLE_SPRING));
      monthOpacity.set(withTiming(1, { duration: 180, easing: EMIL_EASE_OUT }));
    },
    [shouldReduceMotion, monthDragX, monthOpacity]
  );

  const prevMonth = useCallback(() => commitMonthStep(-1), [commitMonthStep]);
  const nextMonth = useCallback(() => commitMonthStep(1), [commitMonthStep]);

  const commitWeekStep = useCallback(
    (deltaWeeks: number) => {
      Haptics.selectionAsync();
      setCurrentWeekMonday((prev) =>
        epochDaysToDateString(dateStringToEpochDays(prev) + deltaWeeks * 7)
      );

      if (shouldReduceMotion) {
        weekDragX.set(0);
        weekOpacity.set(0.55);
        weekOpacity.set(withTiming(1, { duration: 140, easing: EMIL_EASE_OUT }));
        return;
      }

      weekDragX.set(deltaWeeks > 0 ? 22 : -22);
      weekOpacity.set(0.45);
      weekDragX.set(withSpring(0, CALENDAR_SETTLE_SPRING));
      weekOpacity.set(withTiming(1, { duration: 180, easing: EMIL_EASE_OUT }));
    },
    [shouldReduceMotion, weekDragX, weekOpacity]
  );

  const prevWeek = useCallback(() => commitWeekStep(-1), [commitWeekStep]);
  const nextWeek = useCallback(() => commitWeekStep(1), [commitWeekStep]);

  const monthPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-10, 10])
        .onStart(() => {
          monthDidStep.set(false);
        })
        .onUpdate((e) => {
          if (shouldReduceMotion) return;
          monthDragX.set(e.translationX * 0.6);
        })
        .onEnd((e) => {
          const shouldStep =
            Math.abs(e.translationX) > SWIPE_DISTANCE_THRESHOLD ||
            Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

          if (shouldStep) {
            monthDidStep.set(true);
            const delta = e.translationX < 0 ? 1 : -1;
            scheduleOnRN(commitMonthStep, delta);
          } else if (!shouldReduceMotion) {
            monthDragX.set(
              withSpring(0, {
                ...CALENDAR_SETTLE_SPRING,
                velocity: e.velocityX,
              })
            );
          }
        })
        .onFinalize(() => {
          if (!monthDidStep.get() && !shouldReduceMotion) {
            monthDragX.set(withSpring(0, CALENDAR_SETTLE_SPRING));
          }
        }),
    [shouldReduceMotion, monthDragX, monthDidStep, commitMonthStep]
  );

  const weekPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-10, 10])
        .onStart(() => {
          weekDidStep.set(false);
        })
        .onUpdate((e) => {
          if (shouldReduceMotion) return;
          weekDragX.set(e.translationX * 0.6);
        })
        .onEnd((e) => {
          const shouldStep =
            Math.abs(e.translationX) > SWIPE_DISTANCE_THRESHOLD ||
            Math.abs(e.velocityX) > SWIPE_VELOCITY_THRESHOLD;

          if (shouldStep) {
            weekDidStep.set(true);
            const delta = e.translationX < 0 ? 1 : -1;
            scheduleOnRN(commitWeekStep, delta);
          } else if (!shouldReduceMotion) {
            weekDragX.set(
              withSpring(0, {
                ...CALENDAR_SETTLE_SPRING,
                velocity: e.velocityX,
              })
            );
          }
        })
        .onFinalize(() => {
          if (!weekDidStep.get() && !shouldReduceMotion) {
            weekDragX.set(withSpring(0, CALENDAR_SETTLE_SPRING));
          }
        }),
    [shouldReduceMotion, weekDragX, weekDidStep, commitWeekStep]
  );

  const monthAnimStyle = useAnimatedStyle(() => ({
    opacity: monthOpacity.get(),
    transform: [{ translateX: monthDragX.get() }],
  }));

  const weekAnimStyle = useAnimatedStyle(() => ({
    opacity: weekOpacity.get(),
    transform: [{ translateX: weekDragX.get() }],
  }));

  // Subjects lookup map
  const subjectsMap = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const sub of subjects) {
      map.set(sub.id, sub);
    }
    return map;
  }, [subjects]);

  // Build attendance status map for days: dateStr -> 'green' | 'amber' | 'red'
  const dayStatusMap = useMemo(() => {
    const statusMap = new Map<string, 'green' | 'amber' | 'red'>();
    const sessionsByDate = new Map<string, Session[]>();
    for (const s of sessions) {
      if (!sessionsByDate.has(s.date)) {
        sessionsByDate.set(s.date, []);
      }
      sessionsByDate.get(s.date)!.push(s);
    }

    sessionsByDate.forEach((dayList, date) => {
      const held = dayList.filter((s) => s.status === 'present' || s.status === 'absent');
      if (held.length === 0) return;
      const hasAbsent = held.some((s) => s.status === 'absent');
      const hasPresent = held.some((s) => s.status === 'present');
      if (hasAbsent && hasPresent) {
        statusMap.set(date, 'amber');
      } else if (hasAbsent) {
        statusMap.set(date, 'red');
      } else {
        statusMap.set(date, 'green');
      }
    });

    return statusMap;
  }, [sessions]);

  // Resolves sessions for a date from sessions prop, falling back to scheduleSlots
  const getDaySessions = (dateStr: string): Session[] => {
    const existing = sessions.filter((s) => s.date === dateStr);
    if (existing.length > 0) {
      return [...existing].sort((a, b) => a.startTime.localeCompare(b.startTime));
    }

    if (scheduleSlots.length > 0 && subjects.length > 0) {
      const activeSubjectsMap = new Map(
        subjects.filter((s) => !s.archivedAt).map((s) => [s.id, s])
      );
      const [y, m, d] = dateStr.split('-').map(Number);
      const date = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = date.getUTCDay();

      const slotsForDay = scheduleSlots.filter((slot) => {
        const sub = activeSubjectsMap.get(slot.subjectId);
        if (!sub) return false;
        return (
          slot.weekday === dayOfWeek &&
          isSlotEffectiveOnDate(slot, dateStr) &&
          isSubjectActiveOnDate(sub, dateStr)
        );
      });

      const derived: Session[] = slotsForDay.map((slot) => ({
        id: `slot-${slot.id}-${dateStr}`,
        subjectId: slot.subjectId,
        slotId: slot.id,
        date: dateStr,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: null,
        markedAt: null,
      }));
      return derived.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }

    return [];
  };

  // Month grid calculation
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
  let firstDayCol = firstDayOfMonth.getDay() - 1;
  if (firstDayCol < 0) firstDayCol = 6;
  const totalDaysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDayCol; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= totalDaysInMonth; d++) {
    cells.push(d);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  // Group month cells into rows of 7 for pixel-perfect column alignment
  const monthRows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    monthRows.push(cells.slice(i, i + 7));
  }

  // --- MONTH VIEW ---
  const renderMonthView = () => (
    <View>
      {/* Month Header with Navigation */}
      <View className="flex-row items-center justify-between mb-4">
        <TactileChevronButton onPress={prevMonth} accessibilityLabel="Previous month">
          <ChevronLeftIcon size={16} color={colors.textSecondary} strokeWidth={2.4} />
        </TactileChevronButton>
        <Reanimated.View style={monthAnimStyle}>
          <Text
            style={[styles.sfText, { color: colors.text }]}
            className="text-base font-bold tracking-wide"
          >
            {MONTH_NAMES[currentMonth]} {currentYear}
          </Text>
        </Reanimated.View>
        <TactileChevronButton onPress={nextMonth} accessibilityLabel="Next month">
          <ChevronRightIcon size={16} color={colors.textSecondary} strokeWidth={2.4} />
        </TactileChevronButton>
      </View>

      {/* Weekday Labels (M T W T F S S) */}
      <View className="flex-row mb-3">
        {WEEKDAYS.map((label, idx) => (
          <View key={idx} style={{ flex: 1 }} className="items-center justify-center">
            <Text
              style={{
                color: idx === 6 ? '#FF6B72' : colors.textMuted,
              }}
              className="text-xs font-bold"
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      {/* Calendar Grid (Swipeable + Reanimated spring settle) */}
      <GestureDetector gesture={monthPanGesture}>
        <Reanimated.View style={monthAnimStyle}>
        {monthRows.map((row, rowIdx) => (
          <View key={rowIdx} className="flex-row h-12">
            {row.map((dayNum, colIdx) => {
              const cellIdx = rowIdx * 7 + colIdx;
              if (dayNum === null) {
                return <View key={cellIdx} style={{ flex: 1 }} className="h-12" />;
              }

              const monthStr = String(currentMonth + 1).padStart(2, '0');
              const dayStr = String(dayNum).padStart(2, '0');
              const cellDateStr = `${currentYear}-${monthStr}-${dayStr}`;
              const isSelected = selectedDate === cellDateStr;
              const isSunday = colIdx === 6;
              const status = dayStatusMap.get(cellDateStr);

              return (
                <TouchableOpacity
                  key={cellIdx}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatCardDate(cellDateStr)}${status ? `, attendance: ${status}` : ''}${isSelected ? ', selected' : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelectDate(cellDateStr);
                    setSheetDate(cellDateStr);
                    setIsSheetOpen(true);
                  }}
                  style={{ flex: 1 }}
                  className="h-12 items-center justify-center relative"
                >
                  <View
                    style={[
                      isSelected && styles.selectedCell,
                      {
                        borderRadius: 12,
                        borderCurve: 'continuous',
                        backgroundColor: isSelected
                          ? colors.presentBadgeBg
                          : 'transparent',
                      },
                    ]}
                    className="w-9 h-9 items-center justify-center"
                  >
                    <Text
                      style={[
                        styles.sfText,
                        {
                          letterSpacing: -0.1,
                          color: isSunday
                            ? '#FF6B72'
                            : isSelected
                            ? colors.text
                            : colors.textSecondary,
                          fontWeight: isSelected ? '700' : '600',
                          fontVariant: ['tabular-nums'],
                        },
                      ]}
                      className="text-[13px]"
                    >
                      {dayNum}
                    </Text>

                    {/* Absolute indicator dot — zero layout impact on date number centering */}
                    {status && (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 3.5,
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor:
                            status === 'red'
                              ? colors.statusDanger
                              : status === 'amber'
                              ? colors.statusWarning
                              : colors.statusSafe,
                        }}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        </Reanimated.View>
      </GestureDetector>

      {/* Interactive Day Lecture Log Bottom Sheet */}
      <DayLogSheet
        visible={isSheetOpen}
        dateStr={sheetDate}
        sessions={sheetDate ? getDaySessions(sheetDate) : []}
        subjectsMap={subjectsMap}
        holidays={holidays}
        todayDate={todayDate}
        onClose={() => setIsSheetOpen(false)}
        onMarkSession={onMarkSession}
        onBatchMarkDay={onBatchMarkDay}
      />
    </View>
  );

  // --- WEEK VIEW ---
  const renderWeekView = () => {
    const weekDates = getWeekDates(currentWeekMonday);
    const weekRangeLabel = formatWeekRangeLabel(weekDates[0], weekDates[6], todayDate);

    return (
      <View>
        {/* Week Header with Stepper */}
        <View className="flex-row items-center justify-between mb-4">
          <TactileChevronButton onPress={prevWeek} accessibilityLabel="Previous week">
            <ChevronLeftIcon size={16} color={colors.textSecondary} strokeWidth={2.4} />
          </TactileChevronButton>
          <Reanimated.View style={weekAnimStyle}>
            <Text
              style={[
                styles.sfText,
                { color: colors.text, fontVariant: ['tabular-nums'] },
              ]}
              className="text-sm font-bold tracking-wide"
            >
              {weekRangeLabel}
            </Text>
          </Reanimated.View>
          <TactileChevronButton onPress={nextWeek} accessibilityLabel="Next week">
            <ChevronRightIcon size={16} color={colors.textSecondary} strokeWidth={2.4} />
          </TactileChevronButton>
        </View>

        {/* Weekday Labels (M T W T F S S) */}
        <View className="flex-row mb-2">
          {WEEKDAYS.map((label, idx) => (
            <View key={idx} style={{ flex: 1 }} className="items-center justify-center">
              <Text
                style={{
                  color: idx === 6 ? '#FF6B72' : colors.textMuted,
                }}
                className="text-xs font-bold"
              >
                {label}
              </Text>
            </View>
          ))}
        </View>

        {/* Coordinated Week Body Transition (Swipeable + Reanimated spring settle) */}
        <GestureDetector gesture={weekPanGesture}>
          <Reanimated.View style={weekAnimStyle}>
          {/* Weekday Date Strip */}
          <View className="flex-row mb-4">
            {weekDates.map((dateStr, idx) => {
              const isSelected = selectedDate === dateStr;
              const isSunday = idx === 6;
              const dayNum = Number(dateStr.slice(8, 10));
              const status = dayStatusMap.get(dateStr);

              return (
                <WeekDateCell
                  key={dateStr}
                  dateStr={dateStr}
                  isSelected={isSelected}
                  isSunday={isSunday}
                  dayNum={dayNum}
                  status={status}
                  isDark={isDark}
                  colors={colors}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setExpandedDate(dateStr);
                    if (selectedDate !== dateStr) {
                      lastInternalSelectRef.current = dateStr;
                      onSelectDate(dateStr);
                    }
                  }}
                />
              );
            })}
          </View>

          {/* Subtle Divider */}
          <View className="h-[1px] bg-[rgba(0,0,0,0.06)] dark:bg-[rgba(255,255,255,0.08)] mb-4" />

          {/* 7 Daily Agenda Cards */}
          <View>
            {weekDates.map((dateStr) => {
              const daySessions = getDaySessions(dateStr);
              const isSelected = selectedDate === dateStr;
              const isCollapsed = expandedDate !== dateStr;

              return (
                <CollapsibleDayCard
                  key={dateStr}
                  dateStr={dateStr}
                  isToday={dateStr === todayDate}
                  isSelected={isSelected}
                  sessions={daySessions}
                  subjectsMap={subjectsMap}
                  isCollapsed={isCollapsed}
                  onToggleCollapse={() => {
                    const willExpand = expandedDate !== dateStr;
                    setExpandedDate(willExpand ? dateStr : null);
                    if (selectedDate !== dateStr) {
                      lastInternalSelectRef.current = dateStr;
                      onSelectDate(dateStr);
                    }
                  }}
                  onSelect={() => {
                    setExpandedDate(dateStr);
                    if (selectedDate !== dateStr) {
                      lastInternalSelectRef.current = dateStr;
                      onSelectDate(dateStr);
                    }
                  }}
                  onMarkSession={onMarkSession}
                />
              );
            })}
          </View>
          </Reanimated.View>
        </GestureDetector>
      </View>
    );
  };

  return (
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
      className="mx-4 my-2 p-5"
    >
      {/* Card Header: "Calendar log" + Month/Week Segmented Control */}
      <View className="flex-row items-center justify-between mb-4">
        <Text
          style={[styles.sfText, { letterSpacing: -0.3, color: colors.text }]}
          className="text-[17px] font-semibold"
        >
          Calendar log
        </Text>
        {onViewModeChange && (
          <View style={{ width: 144 }}>
            <SegmentedControl
              options={[
                { label: 'Month', value: 'month' },
                { label: 'Week', value: 'week' },
              ]}
              selectedValue={viewMode}
              onSelect={(val) => onViewModeChange(val as 'month' | 'week')}
            />
          </View>
        )}
      </View>

      {viewMode === 'week' ? renderWeekView() : renderMonthView()}
    </View>
  );
};

interface WeekDateCellProps {
  dateStr: string;
  isSelected: boolean;
  isSunday: boolean;
  dayNum: number;
  status?: string;
  isDark: boolean;
  colors: any;
  onPress: () => void;
}

const WeekDateCell: React.FC<WeekDateCellProps> = ({
  dateStr,
  isSelected,
  isSunday,
  dayNum,
  status,
  isDark,
  colors,
  onPress,
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.timing(scale, {
      toValue: 0.92,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      damping: 14,
      stiffness: 260,
      useNativeDriver: true,
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      delayPressIn={0}
      accessibilityRole="button"
      accessibilityLabel={`${formatCardDate(dateStr)}${status ? `, attendance: ${status}` : ''}${isSelected ? ', selected' : ''}`}
      accessibilityState={{ selected: isSelected }}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={{ flex: 1 }}
      className="items-center justify-center relative"
    >
      <Animated.View
        style={[
          isSelected && styles.selectedWeekPill,
          {
            borderRadius: 14,
            borderCurve: 'continuous',
            backgroundColor: isSelected
              ? isDark
                ? 'rgba(255, 255, 255, 0.14)'
                : '#E5E7EB'
              : 'transparent',
            transform: [{ scale }],
          },
        ]}
        className="w-9 h-11 items-center justify-center"
      >
        <Text
          style={[
            styles.sfText,
            {
              letterSpacing: -0.1,
              color: isSunday
                ? '#FF6B72'
                : isSelected
                ? colors.text
                : colors.textSecondary,
              fontWeight: isSelected ? '700' : '600',
              fontVariant: ['tabular-nums'],
            },
          ]}
          className="text-[13px]"
        >
          {dayNum}
        </Text>

        {/* Status dot under date */}
        <View className="h-2 items-center justify-center">
          {status ? (
            <View
              className="w-1.5 h-1.5 rounded-full"
              style={{
                backgroundColor:
                  status === 'red'
                    ? '#FF6B72'
                    : status === 'amber'
                    ? '#FFB020'
                    : colors.statusSafe,
              }}
            />
          ) : null}
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

interface CollapsibleDayCardProps {
  dateStr: string;
  isToday: boolean;
  isSelected: boolean;
  sessions: Session[];
  subjectsMap: Map<string, Subject>;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSelect: () => void;
  onMarkSession?: (session: Session, nextStatus: AttendanceStatus) => void;
}

const CollapsibleDayCard: React.FC<CollapsibleDayCardProps> = ({
  dateStr,
  isToday,
  isSelected,
  sessions,
  subjectsMap,
  isCollapsed,
  onToggleCollapse,
  onSelect,
  onMarkSession,
}) => {
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const headerScale = useSharedValue(1);
  const chevronDeg = useSharedValue(isCollapsed ? 0 : 180);

  useEffect(() => {
    const targetDeg = isCollapsed ? 0 : 180;
    if (shouldReduceMotion) {
      chevronDeg.set(targetDeg);
    } else {
      chevronDeg.set(
        withTiming(targetDeg, { duration: 200, easing: EMIL_EASE_OUT })
      );
    }
  }, [isCollapsed, shouldReduceMotion]);

  const headerScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: headerScale.get() }],
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronDeg.get()}deg` }],
  }));

  const onPressIn = () => {
    if (shouldReduceMotion) return;
    headerScale.set(withTiming(0.97, { duration: 110, easing: EMIL_EASE_OUT }));
  };

  const onPressOut = () => {
    if (shouldReduceMotion) return;
    headerScale.set(withTiming(1, { duration: 160, easing: EMIL_EASE_OUT }));
  };

  const handleHeaderPress = () => {
    Haptics.selectionAsync();
    onToggleCollapse();
  };

  const dayTitle = formatCardDate(dateStr);
  const summary = getDaySummary(sessions);
  const cardLayout = shouldReduceMotion
    ? undefined
    : LinearTransition.duration(200).easing(EMIL_EASE_OUT);

  // If 0 classes, render quiet minimal card matching mockup with edge-to-edge hitbox
  if (sessions.length === 0) {
    return (
      <Reanimated.View layout={cardLayout} style={headerScaleStyle}>
        <View
          style={{
            borderRadius: 18,
            borderCurve: 'continuous',
            backgroundColor: isDark ? colors.cardSubtle : '#F5F5F7',
            borderWidth: 1,
            borderColor: isSelected
              ? colors.statusSafe
              : isDark
              ? 'transparent'
              : 'rgba(0, 0, 0, 0.04)',
          }}
          className="mb-2.5 overflow-hidden"
        >
          <TouchableOpacity
            activeOpacity={0.88}
            delayPressIn={0}
            accessibilityRole="button"
            accessibilityLabel={`${dayTitle}, no classes recorded${isToday ? ', today' : ''}`}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            onPress={() => {
              Haptics.selectionAsync();
              onSelect();
            }}
            style={{ minHeight: 56 }}
            className="flex-row items-center justify-between p-3.5"
          >
          <View>
            <Text
              style={[
                styles.sfText,
                { color: colors.text, fontWeight: '700', letterSpacing: -0.2 },
              ]}
              className="text-[13px]"
            >
              {dayTitle}
            </Text>
            <Text
              style={[styles.sfText, { color: colors.textMuted }]}
              className="text-xs mt-1 font-normal"
            >
              No classes recorded
            </Text>
          </View>
          {isToday && (
            <View
              style={{
                borderRadius: 6,
                backgroundColor: colors.presentBadgeBg,
              }}
              className="px-1.5 py-0.5"
            >
              <Text
                style={{ color: colors.statusSafe }}
                className="text-[10px] font-bold uppercase tracking-wider"
              >
                Today
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </Reanimated.View>
    );
  }

  return (
    <Reanimated.View
      layout={cardLayout}
      style={{
        borderRadius: 18,
        borderCurve: 'continuous',
        backgroundColor: isDark ? colors.cardSubtle : '#F5F5F7',
        borderWidth: 1,
        borderColor: isSelected
          ? colors.statusSafe
          : isDark
          ? 'transparent'
          : 'rgba(0, 0, 0, 0.04)',
      }}
      className="mb-2.5 overflow-hidden"
    >
      <Reanimated.View style={headerScaleStyle}>
        <TouchableOpacity
          activeOpacity={0.88}
          delayPressIn={0}
          accessibilityRole="button"
          accessibilityLabel={`${dayTitle}, ${summary ? summary.text : `${sessions.length} classes`}. Tap to ${isCollapsed ? 'expand' : 'collapse'}.`}
          accessibilityState={{ expanded: !isCollapsed }}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onPress={handleHeaderPress}
          style={{ minHeight: 48 }}
          className="flex-row items-center justify-between px-3.5 py-3.5"
        >
          <View className="flex-row items-center flex-1 pr-2">
            <Text
              style={[
                styles.sfText,
                {
                  color: colors.text,
                  fontWeight: '700',
                  letterSpacing: -0.2,
                },
              ]}
              className="text-[13px]"
            >
              {dayTitle}
            </Text>
            {isToday && (
              <View
                style={{
                  borderRadius: 6,
                  backgroundColor: colors.presentBadgeBg,
                }}
                className="ml-2 px-1.5 py-0.5"
              >
                <Text
                  style={{ color: colors.statusSafe }}
                  className="text-[10px] font-bold uppercase tracking-wider"
                >
                  Today
                </Text>
              </View>
            )}
          </View>

          {/* Right Header: Summary Pill + Chevron */}
          <View className="flex-row items-center">
            {summary && (
              <View
                style={{
                  borderRadius: 10,
                  borderCurve: 'continuous',
                  backgroundColor:
                    summary.type === 'present'
                      ? colors.presentBadgeBg
                      : summary.type === 'absent'
                      ? colors.absentBadgeBg
                      : summary.type === 'mixed'
                      ? 'rgba(255, 176, 32, 0.15)'
                      : colors.actionBg,
                }}
                className="px-2 py-0.5 mr-1.5"
              >
                <Text
                  style={[
                    styles.sfText,
                    {
                      color:
                        summary.type === 'present'
                          ? colors.presentBadgeText
                          : summary.type === 'absent'
                          ? colors.absentBadgeText
                          : summary.type === 'mixed'
                          ? '#FFB020'
                          : colors.textSecondary,
                    },
                  ]}
                  className="text-[11px] font-semibold"
                >
                  {summary.text}
                </Text>
              </View>
            )}

            <Reanimated.View
              style={chevronStyle}
              className="p-0.5"
            >
              <ChevronDownIcon size={14} color={colors.textMuted} strokeWidth={2.4} />
            </Reanimated.View>
          </View>
        </TouchableOpacity>
      </Reanimated.View>

      {/* Expanded Class List */}
      {!isCollapsed && (
        <Reanimated.View
          entering={shouldReduceMotion ? undefined : FadeIn.duration(180).easing(EMIL_EASE_OUT)}
          exiting={shouldReduceMotion ? undefined : FadeOut.duration(120)}
          className="mx-3.5 pb-3.5 pt-2 border-t border-[rgba(0,0,0,0.05)] dark:border-[rgba(255,255,255,0.06)]"
        >
          {sessions.map((ses, idx) => {
            const sub = subjectsMap.get(ses.subjectId);
            const subColor = sub?.color || '#1FB45A';
            const subName = sub?.name || 'Class';
            const isLast = idx === sessions.length - 1;

            return (
              <View
                key={ses.id}
                className={`flex-row items-center justify-between py-2 ${
                  !isLast
                    ? 'border-b border-[rgba(0,0,0,0.04)] dark:border-[rgba(255,255,255,0.05)]'
                    : ''
                }`}
              >
                {/* Left: Color dot, Subject Name, Time */}
                <View className="flex-row items-center flex-1 pr-2">
                  <View
                    style={{ backgroundColor: subColor }}
                    className="w-2.5 h-2.5 rounded-full mr-2.5"
                  />
                  <Text
                    style={[styles.sfText, { color: colors.text }]}
                    numberOfLines={1}
                    className="text-[13px] font-semibold mr-2 max-w-[150px]"
                  >
                    {subName}
                  </Text>
                  <Text
                    style={[
                      styles.sfText,
                      { color: colors.textMuted, fontVariant: ['tabular-nums'] },
                    ]}
                    className="text-xs font-medium"
                  >
                    {formatTime12h(ses.startTime)}
                  </Text>
                </View>

                {/* Right: Interactive Status Badge */}
                <TouchableOpacity
                  disabled={!onMarkSession}
                  activeOpacity={0.72}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole={onMarkSession ? 'button' : undefined}
                  accessibilityLabel={
                    onMarkSession
                      ? `${subName} is ${ses.status || 'unmarked'}. Tap to change status.`
                      : undefined
                  }
                  onPress={() => {
                    if (!onMarkSession) return;
                    Haptics.selectionAsync();
                    onMarkSession(ses, getNextStatus(ses.status));
                  }}
                >
                  {ses.status === 'present' ? (
                    <View
                      style={{
                        borderRadius: 10,
                        borderCurve: 'continuous',
                        backgroundColor: colors.presentBadgeBg,
                      }}
                      className="px-2.5 py-1"
                    >
                      <Text
                        style={[
                          styles.sfText,
                          { color: colors.presentBadgeText },
                        ]}
                        className="text-[11px] font-semibold"
                      >
                        Present
                      </Text>
                    </View>
                  ) : ses.status === 'absent' ? (
                    <View
                      style={{
                        borderRadius: 10,
                        borderCurve: 'continuous',
                        backgroundColor: colors.absentBadgeBg,
                      }}
                      className="px-2.5 py-1"
                    >
                      <Text
                        style={[
                          styles.sfText,
                          { color: colors.absentBadgeText },
                        ]}
                        className="text-[11px] font-semibold"
                      >
                        Absent
                      </Text>
                    </View>
                  ) : ses.status === 'cancelled' ? (
                    <View
                      style={{
                        borderRadius: 10,
                        borderCurve: 'continuous',
                        backgroundColor: colors.cancelledBadgeBg,
                      }}
                      className="px-2.5 py-1"
                    >
                      <Text
                        style={[
                          styles.sfText,
                          { color: colors.cancelledBadgeText },
                        ]}
                        className="text-[11px] font-semibold"
                      >
                        Cancelled
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={{
                        borderRadius: 10,
                        borderCurve: 'continuous',
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.06)'
                          : 'rgba(0, 0, 0, 0.05)',
                      }}
                      className="px-2.5 py-1"
                    >
                      <Text
                        style={[styles.sfText, { color: colors.textMuted }]}
                        className="text-[11px] font-medium"
                      >
                        Unmarked
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
        </Reanimated.View>
      )}
    </Reanimated.View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 3,
  },
  selectedCell: {
    shadowColor: '#3DDC84',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  selectedWeekPill: {
    shadowColor: 'rgba(0, 0, 0, 0.12)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
    includeFontPadding: false,
  },
});