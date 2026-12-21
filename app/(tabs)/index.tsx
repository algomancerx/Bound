import React, { useMemo, useState, useRef, useEffect } from 'react';
import { View, Text, ScrollView, FlatList, TouchableOpacity, Platform, StyleSheet, Animated, AppState } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Haptics } from '../../src/utils/haptics';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';
import { DatePillSelector } from '../../src/components/DatePillSelector';
import { HeroAttendanceCard } from '../../src/components/HeroAttendanceCard';
import { getTodayDateString } from '../../src/domain/attendance';
import { addDaysToDate, formatShortPlannerDate } from '../../src/domain/planner';
import { ClassCard } from '../../src/components/ClassCard';
import Reanimated, { Easing, FadeIn, useReducedMotion } from 'react-native-reanimated';
import {
  PlusIcon,
  CalendarIcon,
  MoreHorizontalIcon,
  CopyCheckIcon,
  CalendarSparklesIcon,
  CalendarOffIcon,
  CalendarPlusIcon,
  CircleCheckIcon,
} from '../../src/components/icons';
import { DropdownMenu } from '../../src/components/DropdownMenu';
import { useTheme } from '../../src/utils/theme';
import { fontFamilyNames } from '../../src/utils/typography';
import { toast } from 'sonner-native';

const EMIL_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface TactilePillProps {
  onPress: () => void;
  style?: any;
  className?: string;
  hitSlop?: any;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: any;
  children: React.ReactNode;
}

const TactilePill: React.FC<TactilePillProps> = ({
  onPress,
  style,
  className = '',
  hitSlop = { top: 8, bottom: 8, left: 6, right: 6 },
  disabled = false,
  accessibilityLabel,
  accessibilityRole = 'button',
  children,
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    if (disabled) return;
    Animated.timing(scale, {
      toValue: 0.95,
      duration: 100,
      useNativeDriver: true,
    }).start();
  };

  const onPressOut = () => {
    if (disabled) return;
    Animated.spring(scale, {
      toValue: 1,
      damping: 14,
      stiffness: 240,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }], justifyContent: 'center', alignItems: 'center' }}>
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        hitSlop={hitSlop}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={onPress}
        style={style}
        className={className}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

export default function AttendanceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    subjects,
    scheduleSlots,
    sessions,
    holidays,
    selectedDate,
    setSelectedDate,
    getPooledStats,
    getAllSubjectStats,
    getSessionsForDate,
    markSession,
    setSessionStatus,
    batchMarkDay,
    toggleHoliday,
    isDateHoliday,
    settings,
  } = useAttendanceStore();

  const scrollBottomPadding = Math.max(insets.bottom, 16) + 70 + 24;

  const pooledStats = getPooledStats();
  const allSubjectStats = getAllSubjectStats();
  const daySessions = getSessionsForDate(selectedDate);
  const isHoliday = isDateHoliday(selectedDate);

  const subjectMap = useMemo(() => {
    return new Map(subjects.map((s) => [s.id, s]));
  }, [subjects]);

  const subjectStatsMap = useMemo(() => {
    return new Map(allSubjectStats.map((st) => [st.subject.id, st]));
  }, [allSubjectStats]);

  const isTogglingHolidayRef = useRef(false);
  const handleToggleHoliday = () => {
    if (isTogglingHolidayRef.current) return;
    isTogglingHolidayRef.current = true;
    Haptics.selectionAsync();
    toggleHoliday(selectedDate);
    setTimeout(() => {
      isTogglingHolidayRef.current = false;
    }, 400);
  };

  // Midnight date rollover handler when app resumes
  useEffect(() => {
    let lastKnownToday = getTodayDateString();
    const sub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        const currentToday = getTodayDateString();
        if (currentToday !== lastKnownToday) {
          const prev = lastKnownToday;
          lastKnownToday = currentToday;
          if (useAttendanceStore.getState().selectedDate === prev) {
            setSelectedDate(currentToday);
          }
        }
      }
    });
    return () => sub.remove();
  }, [setSelectedDate]);

  const shouldReduceMotion = useReducedMotion() ?? false;
  const activePooledStats = pooledStats;
  const activeDaySessions = daySessions;
  const activeSubjectMap = subjectMap;
  const hasUnmarkedClasses = activeDaySessions.some((s) => s.status === null);
  const isDayComplete =
    activeDaySessions.length > 0 && !hasUnmarkedClasses && !isHoliday;

  const todayStr = getTodayDateString();
  const sectionTitle = useMemo(() => {
    if (selectedDate === todayStr) return "Today's classes";
    if (selectedDate === addDaysToDate(todayStr, -1)) return "Yesterday's classes";
    if (selectedDate === addDaysToDate(todayStr, 1)) return "Tomorrow's classes";
    return formatShortPlannerDate(selectedDate);
  }, [selectedDate, todayStr]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <FlatList
        data={activeDaySessions}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={5}
        ListHeaderComponent={
          <>
            {/* Hero Card */}
            <HeroAttendanceCard stats={activePooledStats} />

            {/* Interactive Week Strip with Status & Unmarked Dots */}
            <DatePillSelector
              selectedDate={selectedDate}
              todayDate={getTodayDateString()}
              onSelectDate={setSelectedDate}
              sessions={sessions}
              scheduleSlots={scheduleSlots}
              subjects={subjects}
              holidays={holidays}
            />

            {/* Holiday Banner if day is marked as Holiday */}
            {isHoliday && (
              <View
                style={{
                  backgroundColor: isDark
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'rgba(245, 158, 11, 0.14)',
                }}
                className="mx-4 my-2 p-4 rounded-2xl flex-row items-center justify-between"
              >
                <View className="flex-1 pr-2">
                  <View className="flex-row items-center mb-0.5">
                    <CalendarSparklesIcon
                      size={16}
                      color={colors.statusWarning}
                      strokeWidth={2}
                    />
                    <Text
                      style={{ color: colors.statusWarning }}
                      className="text-sm font-bold ml-1.5"
                    >
                      Holiday Marked
                    </Text>
                  </View>
                  <Text
                    style={{ color: colors.textMuted }}
                    className="text-xs mt-0.5"
                  >
                    Classes on this day are excluded from attendance counts.
                  </Text>
                </View>
                <TactilePill
                  onPress={handleToggleHoliday}
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(245, 158, 11, 0.20)'
                      : 'rgba(245, 158, 11, 0.18)',
                  }}
                  className="px-3 py-1.5 rounded-full"
                >
                  <Text
                    style={{ color: colors.statusWarning }}
                    className="text-xs font-bold"
                  >
                    Undo
                  </Text>
                </TactilePill>
              </View>
            )}

            {/* Section Header: Dynamic Date Title & Action Pills */}
            <View className="flex-row items-center justify-between px-5 mt-4 mb-2">
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={[
                  styles.sfText,
                  { letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
                ]}
                className="text-[18px] font-bold mr-2"
              >
                {sectionTitle}
              </Text>

              {subjects.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                {/* Batch Mark Pill */}
                <TactilePill
                  accessibilityRole="button"
                  accessibilityLabel="Mark all classes present"
                  disabled={!hasUnmarkedClasses}
                  onPress={() => {
                    const count = batchMarkDay(selectedDate);
                    if (count > 0) {
                      if (!isHoliday) {
                        Haptics.notificationAsync(
                          Haptics.NotificationFeedbackType.Success
                        );
                      } else {
                        Haptics.selectionAsync();
                      }
                      toast.success(
                        count === 1
                          ? 'Class marked Present'
                          : `All ${count} classes marked Present`
                      );
                    } else {
                      Haptics.selectionAsync();
                      toast.info('All classes are already marked');
                    }
                  }}
                  style={[
                    styles.pillButton,
                    {
                      paddingHorizontal: 12,
                      backgroundColor: colors.glassBg,
                      shadowColor: colors.cardShadow,
                      flexDirection: 'row',
                      opacity: hasUnmarkedClasses ? 1 : 0.45,
                    },
                  ]}
                >
                  <View style={{ marginRight: 5 }}>
                    <CopyCheckIcon
                      size={13.5}
                      color={colors.textSecondary}
                      strokeWidth={2}
                    />
                  </View>
                  <Text
                    style={[
                      styles.sfText,
                      {
                        color: colors.textSecondary,
                        fontSize: 12,
                        fontWeight: '600',
                        includeFontPadding: false,
                      },
                    ]}
                  >
                    All Present
                  </Text>
                </TactilePill>

                {/* Dropdown Menu (Extra Class & Holiday) */}
                <DropdownMenu
                  items={[
                    {
                      key: 'extra-class',
                      label: 'Add Extra Class',
                      description: 'Log an unscheduled or makeup lecture',
                      icon: (
                        <CalendarPlusIcon
                          size={16}
                          color={colors.textSecondary}
                          strokeWidth={2}
                        />
                      ),
                      onSelect: () => {
                        router.push('/modals/extra-class');
                      },
                    },
                    {
                      key: 'holiday-toggle',
                      label: isHoliday ? 'Remove Holiday' : 'Mark as Holiday',
                      description: isHoliday
                        ? 'Resume attendance tracking for today'
                        : 'Exclude today from attendance counts',
                      active: isHoliday,
                      badge: isHoliday ? 'Active' : undefined,
                      separatorBefore: true,
                      icon: isHoliday ? (
                        <CalendarOffIcon
                          size={16}
                          color={colors.statusWarning}
                          strokeWidth={2}
                        />
                      ) : (
                        <CalendarSparklesIcon
                          size={16}
                          color={colors.textSecondary}
                          strokeWidth={2}
                        />
                      ),
                      onSelect: () => {
                        const willBeHoliday = !isHoliday;
                        handleToggleHoliday();
                        if (willBeHoliday) {
                          toast.info('Marked as Holiday', {
                            description: 'Classes excluded from attendance statistics',
                          });
                        } else {
                          toast.info('Holiday removed');
                        }
                      },
                    },
                  ]}
                  trigger={({ open }) => (
                    <TactilePill
                      onPress={open}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={[
                        styles.pillButton,
                        {
                          width: 38,
                          backgroundColor: isHoliday
                            ? isDark
                              ? 'rgba(245, 158, 11, 0.20)'
                              : 'rgba(245, 158, 11, 0.15)'
                            : colors.glassBg,
                          shadowColor: colors.cardShadow,
                        },
                      ]}
                    >
                      <MoreHorizontalIcon
                        size={16}
                        color={
                          isHoliday
                            ? colors.statusWarning
                            : colors.textSecondary
                        }
                      />
                    </TactilePill>
                  )}
                />
              </View>
              )}
            </View>
          </>
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              {
                borderRadius: 28,
                borderCurve: 'continuous',
                backgroundColor: colors.card,
                shadowColor: colors.cardShadow,
              },
            ]}
            className="mx-4 my-6 p-8 items-center justify-center"
          >
            <View
              style={{
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.07)'
                  : 'rgba(0, 0, 0, 0.05)',
                borderRadius: 22,
                borderCurve: 'continuous',
              }}
              className="w-16 h-16 items-center justify-center mb-3"
            >
              <CalendarIcon size={32} color={colors.textMuted} />
            </View>
            <Text
              style={[
                styles.sfText,
                { color: colors.text, fontFamily: fontFamilyNames.bold },
              ]}
              className="text-base font-semibold mb-1 text-center"
            >
              {subjects.length === 0 ? 'No subjects yet' : 'No classes today'}
            </Text>

            <Text
              style={{
                color: colors.textMuted,
                fontFamily: fontFamilyNames.regular,
              }}
              className={`text-xs text-center ${subjects.length === 0 ? 'mb-4' : 'mb-1'}`}
            >
              {subjects.length === 0
                ? 'Add your subjects to start tracking attendance and safe skips.'
                : 'Enjoy your free time, or tap the menu (···) to log a makeup class.'}
            </Text>

            {subjects.length === 0 && (
              <TouchableOpacity
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Add Your First Subject"
                onPress={() => router.push('/modals/subject-editor')}
                style={{
                  backgroundColor: colors.primaryButton,
                  paddingHorizontal: 20,
                  paddingVertical: 12,
                  borderRadius: 999,
                }}
                className="flex-row items-center gap-2"
              >
                <PlusIcon size={16} color={colors.primaryButtonText} strokeWidth={2.6} />
                <Text style={[styles.sfText, { color: colors.primaryButtonText, fontWeight: '800', fontSize: 13 }]}>
                  Add Your First Subject
                </Text>
              </TouchableOpacity>
            )}
          </View>
        }
        renderItem={({ item: session }) => {
          const st = subjectStatsMap.get(session.subjectId);
          const bufferTier: 'safe' | 'warning' | 'danger' | 'neutral' =
            !st || st.totalHeld === 0
              ? 'neutral'
              : st.totalHeld === 1 && st.attended === 1
              ? 'safe'
              : st.canMiss === 0 && st.totalHeld > 1 && !st.isBelow
              ? 'warning'
              : st.isSafe
              ? 'safe'
              : st.isClose
              ? 'warning'
              : 'danger';

          return (
            <ClassCard
              session={session}
              subject={activeSubjectMap.get(session.subjectId)}
              primaryLabel={settings.primaryCardLabel}
              bufferLabel={st?.statusLabel}
              bufferTier={bufferTier}
              onMark={(status) => {
                const prevStatus = session.status;
                const finalStatus = prevStatus === status ? null : status;
                const isLastUnmarked =
                  !isHoliday &&
                  prevStatus === null &&
                  finalStatus !== null &&
                  activeDaySessions.every(
                    (s) => s.id === session.id || s.status !== null
                  );
                markSession(session.id, status);
                if (isLastUnmarked) {
                  Haptics.notificationAsync(
                    Haptics.NotificationFeedbackType.Success
                  );
                }
                const subjectName = activeSubjectMap.get(session.subjectId)?.name || 'Class';
                const statusWord = finalStatus
                  ? `${finalStatus.charAt(0).toUpperCase()}${finalStatus.slice(1)}`
                  : 'Unmarked';
                toast.success(
                  finalStatus
                    ? `${subjectName} marked ${statusWord}`
                    : `${subjectName} unmarked`,
                  {
                    action: {
                      label: 'Undo',
                      onClick: () => setSessionStatus(session.id, prevStatus),
                    },
                  }
                );
              }}
            />
          );
        }}
        ListFooterComponent={
          isDayComplete ? (
            <Reanimated.View
              entering={
                shouldReduceMotion
                  ? undefined
                  : FadeIn.duration(220).easing(EMIL_EASE_OUT)
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 14,
                gap: 6,
              }}
            >
              <CircleCheckIcon size={14} color={colors.statusSafe} />
              <Text
                style={[
                  styles.sfText,
                  {
                    color: colors.textMuted,
                    fontSize: 12.5,
                    fontWeight: '600',
                  },
                ]}
              >
                {selectedDate === todayStr
                  ? 'All done for today'
                  : 'All classes marked'}
              </Text>
            </Reanimated.View>
          ) : undefined
        }
      />

    </View>
  );
}

const styles = StyleSheet.create({
  pillButton: {
    height: 38,
    borderRadius: 19,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  emptyCard: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 2,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
  },
});