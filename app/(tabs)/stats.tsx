import React, { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';
import { CalendarCard } from '../../src/components/CalendarCard';
import { BySubjectBreakdownCard } from '../../src/components/BySubjectBreakdownCard';
import { useTheme } from '../../src/utils/theme';
import { getTodayDateString } from '../../src/domain/attendance';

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
    getSessionsForDate,
    getAllSubjectStats,
  } = useAttendanceStore();

  const statsList = getAllSubjectStats();
  const scrollBottomPadding = Math.max(insets.bottom, 16) + 70 + 24;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
        showsVerticalScrollIndicator={false}
      >
        {/* By Subject Progress Breakdown Card (Top Card) */}
        <BySubjectBreakdownCard statsList={statsList} />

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
        />
      </ScrollView>
    </View>
  );
}
