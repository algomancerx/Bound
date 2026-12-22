import React, { useState } from 'react';
import { View, ScrollView, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';
import { CalendarCard } from '../../src/components/CalendarCard';
import { BySubjectBreakdownCard } from '../../src/components/BySubjectBreakdownCard';
import { useTheme } from '../../src/utils/theme';
import { Haptics } from '../../src/utils/haptics';
import { fontFamilyNames } from '../../src/utils/typography';
import { toast } from 'sonner-native';
import { getTodayDateString } from '../../src/domain/attendance';
import { AttendanceStatus, Session } from '../../src/types';
import { CalendarPlusIcon, ChevronRightIcon, ZapIcon } from '../../src/components/icons';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const LeavePlannerCard: React.FC<{ isPro: boolean }> = ({ isPro }) => {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const onPressIn = () => {
    if (shouldReduceMotion) return;
    scale.set(withTiming(0.98, { duration: 110, easing: EASE_OUT }));
  };

  const onPressOut = () => {
    if (shouldReduceMotion) return;
    scale.set(withTiming(1, { duration: 160, easing: EASE_OUT }));
  };

  return (
    <Animated.View style={animatedStyle} className="mx-4 my-1.5">
      <TouchableOpacity
        activeOpacity={0.86}
        delayPressIn={0}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          Haptics.selectionAsync();
          router.push({ pathname: '/planner', params: { mode: 'skip' } });
        }}
        accessibilityRole="button"
        accessibilityLabel="Open Attendance planner"
        style={[
          styles.plannerCard,
          {
            borderRadius: 24,
            borderCurve: 'continuous',
            backgroundColor: colors.card,
            shadowColor: colors.cardShadow,
          },
        ]}
        className="px-5 py-4 flex-row items-center justify-between"
      >
        <View className="flex-row items-center flex-1 pr-3">
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 14,
              borderCurve: 'continuous',
              backgroundColor: isDark
                ? 'rgba(255, 176, 32, 0.14)'
                : 'rgba(217, 119, 6, 0.12)',
              marginRight: 12,
            }}
            className="items-center justify-center"
          >
            <CalendarPlusIcon
              size={18}
              color={isDark ? '#FFB020' : '#B26A00'}
              strokeWidth={2}
            />
          </View>
          <View className="flex-1">
            <View className="flex-row items-center">
              <Text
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
                Attendance planner
              </Text>
              {!isPro && (
                <View
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(255, 176, 32, 0.16)'
                      : 'rgba(217, 119, 6, 0.14)',
                    borderRadius: 999,
                    marginLeft: 7,
                  }}
                  className="px-2 py-0.5 flex-row items-center"
                >
                  <ZapIcon size={10} color={isDark ? '#FFB020' : '#B26A00'} />
                  <Text
                    style={[
                      styles.sfText,
                      {
                        color: isDark ? '#FFB020' : '#B26A00',
                        fontFamily: fontFamilyNames.bold,
                      },
                    ]}
                    className="text-[10px] ml-0.5 uppercase"
                  >
                    Pro
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[
                styles.sfText,
                { color: colors.textMuted, fontFamily: fontFamilyNames.regular },
              ]}
              className="text-[12px] mt-0.5"
              numberOfLines={1}
            >
              Simulate skipping or attending dates
            </Text>
          </View>
        </View>

        <ChevronRightIcon size={16} color={colors.textMuted} strokeWidth={2.4} />
      </TouchableOpacity>
    </Animated.View>
  );
};

export default function StatsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [statsSelectedDate, setStatsSelectedDate] = useState(() => getTodayDateString());
  const {
    statsFilter,
    setStatsFilter,
    sessions,
    subjects,
    scheduleSlots,
    holidays,
    isPro,
    getSessionsForDate,
    getAllSubjectStats,
    setSessionStatus,
    batchMarkDay,
  } = useAttendanceStore();

  const statsList = getAllSubjectStats();
  const scrollBottomPadding = Math.max(insets.bottom, 16) + 70 + 24;

  const handleMarkSession = (session: Session, nextStatus: AttendanceStatus) => {
    let targetId = session.id;
    let prevStatus = session.status;

    if (targetId.startsWith('slot-')) {
      const persisted = getSessionsForDate(session.date);
      const match = persisted.find(
        (s) =>
          (session.slotId && s.slotId === session.slotId) ||
          (s.subjectId === session.subjectId && s.startTime === session.startTime)
      );
      if (!match) return;
      targetId = match.id;
      prevStatus = match.status;
    }

    setSessionStatus(targetId, nextStatus);
    const label = nextStatus
      ? `Marked ${nextStatus.charAt(0).toUpperCase()}${nextStatus.slice(1)}`
      : 'Cleared status';
    toast.success(label, {
      action: {
        label: 'Undo',
        onClick: () => setSessionStatus(targetId, prevStatus),
      },
    });
  };

  const handleBatchMarkDay = (dateStr: string) => {
    const count = batchMarkDay(dateStr);
    if (count > 0) {
      toast.success(
        count === 1 ? 'Class marked Present' : `All ${count} classes marked Present`
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
        showsVerticalScrollIndicator={false}
      >
        {/* By Subject Progress Breakdown Card (Top Card) */}
        <BySubjectBreakdownCard statsList={statsList} />

        {/* Leave Planner Entry Card (Above Calendar) */}
        {subjects.some((s) => !s.archivedAt) && <LeavePlannerCard isPro={isPro} />}

        {/* Integrated Calendar Log Card (Month or Week with daily agenda) */}
        <CalendarCard
          selectedDate={statsSelectedDate}
          sessions={sessions}
          subjects={subjects}
          scheduleSlots={scheduleSlots}
          holidays={holidays}
          getSessionsForDate={getSessionsForDate}
          onSelectDate={setStatsSelectedDate}
          viewMode={statsFilter}
          onViewModeChange={setStatsFilter}
          todayDate={getTodayDateString()}
          onMarkSession={handleMarkSession}
          onBatchMarkDay={handleBatchMarkDay}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  plannerCard: {
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
    includeFontPadding: false,
  },
});