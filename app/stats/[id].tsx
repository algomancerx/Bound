import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Animated,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import Reanimated, {
  Easing as ReanimatedEasing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { NumberFlow } from 'number-flow-react-native';
import { toast } from 'sonner-native';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';
import { useTheme } from '../../src/utils/theme';
import { Haptics } from '../../src/utils/haptics';
import {
  ChevronLeftIcon,
  ChevronDownIcon,
  RefreshIcon,
  PlusIcon,
  MinusIcon,
  CalendarPlusIcon,
  ArrowRightIcon,
  EditIcon,
} from '../../src/components/icons';
import { AttendanceStatus } from '../../src/types';
import { fontFamilyNames } from '../../src/utils/typography';
import { ProgressBar } from '../../src/components/ProgressBar';
import { formatTime12h } from '../../src/domain/attendance';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const COLLAPSED_LECTURES_LIMIT = 7;

function withHexAlpha(hex: string | undefined, alphaHex: string, fallback: string): string {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return fallback;
  return `${hex}${alphaHex}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function SubjectDetailStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  const subjects = useAttendanceStore((state) => state.subjects);
  const sessions = useAttendanceStore((state) => state.sessions);
  const markSession = useAttendanceStore((state) => state.markSession);
  const settings = useAttendanceStore((state) => state.settings);

  const [activeSubjectId, setActiveSubjectId] = useState<string>(id || subjects[0]?.id || '');

  useEffect(() => {
    if (id && id !== activeSubjectId) {
      setActiveSubjectId(id);
      setSimAttendDelta(0);
      setSimSkipDelta(0);
      setIsLecturesExpanded(false);
      hasAutoExpandedRef.current = false;
    }
  }, [id]);

  // What-if simulator deltas
  const [simAttendDelta, setSimAttendDelta] = useState<number>(0);
  const [simSkipDelta, setSimSkipDelta] = useState<number>(0);
  const [barTrackWidth, setBarTrackWidth] = useState<number>(0);
  const [targetLabelWidth, setTargetLabelWidth] = useState<number>(0);
  const [isLecturesExpanded, setIsLecturesExpanded] = useState<boolean>(false);
  const shouldReduceMotion = useReducedMotion() ?? false;
  const chevronRotation = useSharedValue(0);
  const lecturesToggleScale = useSharedValue(1);

  useEffect(() => {
    const target = isLecturesExpanded ? 180 : 0;
    if (shouldReduceMotion) {
      chevronRotation.value = target;
      return;
    }
    chevronRotation.value = withTiming(target, {
      duration: 200,
      easing: ReanimatedEasing.bezier(0.23, 1, 0.32, 1),
    });
  }, [isLecturesExpanded, shouldReduceMotion, chevronRotation]);

  const lecturesChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));

  const lecturesToggleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: lecturesToggleScale.value }],
  }));

  const onLecturesTogglePressIn = () => {
    if (shouldReduceMotion) return;
    lecturesToggleScale.value = withTiming(0.97, {
      duration: 120,
      easing: ReanimatedEasing.bezier(0.23, 1, 0.32, 1),
    });
  };

  const onLecturesTogglePressOut = () => {
    if (shouldReduceMotion) return;
    lecturesToggleScale.value = withTiming(1, {
      duration: 150,
      easing: ReanimatedEasing.bezier(0.23, 1, 0.32, 1),
    });
  };

  const hasAutoExpandedRef = useRef(false);

  const configureLecturesLayoutAnimation = () => {
    LayoutAnimation.configureNext({
      duration: 220,
      create: {
        type: LayoutAnimation.Types.easeOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.easeOut,
      },
      delete: {
        type: LayoutAnimation.Types.easeOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
  };

  const handleToggleLectures = () => {
    Haptics.selectionAsync();
    hasAutoExpandedRef.current = true;
    configureLecturesLayoutAnimation();
    setIsLecturesExpanded((prev) => !prev);
  };

  const handleContentScroll = (e: {
    nativeEvent: {
      layoutMeasurement: { height: number };
      contentOffset: { y: number };
      contentSize: { height: number };
    };
  }) => {
    if (
      isLecturesExpanded ||
      hasAutoExpandedRef.current ||
      markedSessions.length <= COLLAPSED_LECTURES_LIMIT
    ) {
      return;
    }
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distanceFromBottom =
      contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (contentOffset.y > 40 && distanceFromBottom <= 80) {
      hasAutoExpandedRef.current = true;
      configureLecturesLayoutAnimation();
      setIsLecturesExpanded(true);
    }
  };

  const activeSubject = useMemo(() => {
    if (id) {
      return subjects.find((s) => s.id === id);
    }
    return subjects.find((s) => s.id === activeSubjectId) || subjects[0];
  }, [subjects, activeSubjectId, id]);

  const targetPercentage = activeSubject?.targetPct ?? settings.globalTargetPct ?? 75;

  // Filter marked sessions for active subject sorted newest first (most recent marked class on top)
  const markedSessions = useMemo(() => {
    if (!activeSubject) return [];
    return sessions
      .filter(
        (s) =>
          s.subjectId === activeSubject.id &&
          s.status !== null &&
          (s.status === 'present' || s.status === 'absent' || s.status === 'cancelled')
      )
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.startTime || '').localeCompare(a.startTime || '');
      });
  }, [sessions, activeSubject]);

  // Base counts
  const actualAttended = useMemo(() => {
    return (
      (activeSubject?.baselinePresent || 0) +
      markedSessions.filter((s) => s.status === 'present').length
    );
  }, [markedSessions, activeSubject]);

  const actualMissed = useMemo(() => {
    return (
      (activeSubject?.baselineAbsent || 0) +
      markedSessions.filter((s) => s.status === 'absent').length
    );
  }, [markedSessions, activeSubject]);

  const actualHeld = useMemo(() => {
    return actualAttended + actualMissed;
  }, [actualAttended, actualMissed]);

  // Simulated counts
  const simAttended = actualAttended + simAttendDelta;
  const simMissed = actualMissed + simSkipDelta;
  const simTotalHeld = actualHeld + simAttendDelta + simSkipDelta;

  const percentage = simTotalHeld > 0 ? (simAttended / simTotalHeld) * 100 : 0;
  const roundedPct = simTotalHeld > 0 ? Math.round(percentage * 10) / 10 : 0;
  const isSimulationActive = simAttendDelta > 0 || simSkipDelta > 0;

  // Buffer and Recovery Math (matches computeSubjectStats in src/domain/attendance.ts)
  const targetFrac = targetPercentage / 100;
  const isBelow = simTotalHeld > 0 && roundedPct < targetPercentage;
  const isClose = simTotalHeld > 0 && roundedPct >= targetPercentage && roundedPct < targetPercentage + 3;
  const isSafe = simTotalHeld > 0 && roundedPct >= targetPercentage + 3;

  let safeSkips = 0;
  let mustAttend = 0;
  let marginText = '';
  let adviceCopy = '';

  if (simTotalHeld === 0) {
    marginText = 'No classes held';
    adviceCopy = 'Start logging attendance once semester sessions begin.';
  } else if (!isBelow) {
    if (targetFrac >= 1) {
      safeSkips = 0;
    } else if (targetFrac <= 0) {
      safeSkips = 999;
    } else {
      safeSkips = Math.max(0, Math.floor(simAttended / targetFrac) - simTotalHeld);
    }
    marginText = `+${safeSkips} skips margin`;
    adviceCopy = safeSkips === 0
      ? `On track at ${targetPercentage}%. You cannot skip upcoming lectures without dropping.`
      : `Can skip ${safeSkips} upcoming lecture${safeSkips > 1 ? 's' : ''} and remain at ${targetPercentage}%.`;
  } else {
    if (targetFrac >= 1) {
      mustAttend = 999;
      marginText = 'Cannot reach 100%';
      adviceCopy = "100% isn't reachable this term. Lower your target to track recovery.";
    } else {
      const needed = (targetFrac * simTotalHeld - simAttended) / (1 - targetFrac);
      mustAttend = Math.max(1, Math.ceil(needed));
      marginText = `Need ${mustAttend} classes`;
      adviceCopy = `Attend the next ${mustAttend} lecture${mustAttend > 1 ? 's' : ''} in a row to recover to ${targetPercentage}%.`;
    }
  }

  const statusColor = simTotalHeld === 0
    ? colors.textMuted
    : isBelow
    ? colors.statusDanger
    : isClose
    ? colors.statusWarning
    : colors.statusSafe;

  // Fast date formatting without Hermes Intl overhead: "Nov 3  Tue · 11:00 AM"
  const formatSessionLabel = (dateStr: string, time?: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const monthStr = SHORT_MONTHS[m - 1] || '';
    const weekdayStr = SHORT_DAYS[dateObj.getDay()] || '';
    const formattedTime = time ? formatTime12h(time) : '';
    const timeStr = formattedTime ? ` · ${formattedTime}` : '';
    return `${monthStr} ${d}  ${weekdayStr}${timeStr}`;
  };

  // Quick cycle session status
  const cycleStatus = (sessionId: string, currentStatus: AttendanceStatus) => {
    let nextStatus: AttendanceStatus = 'present';
    if (currentStatus === 'present') nextStatus = 'absent';
    else if (currentStatus === 'absent') nextStatus = 'cancelled';
    else if (currentStatus === 'cancelled') nextStatus = 'present';
    else nextStatus = 'present';

    Haptics.selectionAsync();
    markSession(sessionId, nextStatus);

    const labels: Record<string, string> = {
      present: 'Marked Present',
      absent: 'Marked Absent',
      cancelled: 'Marked Cancelled',
    };
    toast.success(labels[nextStatus] || 'Attendance updated');
  };

  if (!activeSubject) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
        <View
          style={{ borderBottomColor: colors.divider }}
          className="flex-row items-center justify-between px-4 py-2.5 border-b"
        >
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => {
              Haptics.selectionAsync();
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/stats');
              }
            }}
            className="flex-row items-center py-1 pr-3"
          >
            <ChevronLeftIcon size={18} color={colors.textSecondary} strokeWidth={2.4} />
            <Text
              style={[
                styles.sfText,
                { color: colors.textSecondary, letterSpacing: -0.2 },
              ]}
              className="text-base font-semibold ml-1"
            >
              Back
            </Text>
          </TouchableOpacity>
        </View>

        <View className="flex-1 items-center justify-center px-6">
          <View
            style={{
              width: '100%',
              maxWidth: 360,
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
              borderWidth: 1,
              borderRadius: 28,
              borderCurve: 'continuous',
              padding: 24,
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                fontFamily: fontFamilyNames.bold,
                color: colors.text,
              }}
              className="text-lg text-center mb-2"
            >
              Subject not found
            </Text>
            <Text
              style={{
                fontFamily: fontFamilyNames.regular,
                color: colors.textSecondary,
              }}
              className="text-sm text-center mb-6 leading-5"
            >
              This subject may have been removed or the link is out of date.
            </Text>

            <View className="w-full" style={{ gap: 10 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.replace('/(tabs)/stats');
                }}
                style={{
                  backgroundColor: colors.primaryButton,
                  borderRadius: 999,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilyNames.bold,
                    color: colors.primaryButtonText,
                  }}
                  className="text-sm"
                >
                  View Stats
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.replace('/(tabs)/subjects');
                }}
                style={{
                  backgroundColor: colors.actionBg,
                  borderColor: colors.actionBorder,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilyNames.semiBold,
                    color: colors.text,
                  }}
                  className="text-sm"
                >
                  View Subjects
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      edges={['top']}
    >
      {/* Top Navigation Bar: Back button */}
      <View
        style={{ borderBottomColor: colors.divider }}
        className="flex-row items-center justify-between px-4 py-2.5 border-b"
      >
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => {
            Haptics.selectionAsync();
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)/stats');
            }
          }}
          className="flex-row items-center py-1 pr-3"
        >
          <ChevronLeftIcon size={18} color={colors.textSecondary} strokeWidth={2.4} />
          <Text
            style={[
              styles.sfText,
              { color: colors.textSecondary, letterSpacing: -0.2 },
            ]}
            className="text-base font-semibold ml-1"
          >
            Back
          </Text>
        </TouchableOpacity>

        <View className="flex-row items-center gap-2">
          {isSimulationActive && (
            <TouchableOpacity
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Reset What-If simulation"
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => {
                Haptics.selectionAsync();
                setSimAttendDelta(0);
                setSimSkipDelta(0);
                toast.info('Simulation reset');
              }}
              style={{
                backgroundColor: isDark ? 'rgba(255, 176, 32, 0.16)' : 'rgba(217, 119, 6, 0.12)',
                borderRadius: 999,
              }}
              className="flex-row items-center px-2.5 py-1.5"
            >
              <RefreshIcon size={12} color={colors.statusWarning} />
              <Text
                style={[
                  styles.sfText,
                  { color: colors.statusWarning },
                ]}
                className="text-xs font-semibold ml-1.5"
              >
                Reset
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${activeSubject.name}`}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={() => {
              Haptics.selectionAsync();
              router.push({
                pathname: '/modals/subject-editor',
                params: { subjectId: activeSubject.id },
              });
            }}
            style={{
              backgroundColor: colors.actionBg,
              borderRadius: 999,
              borderCurve: 'continuous',
            }}
            className="flex-row items-center px-3 py-1.5"
          >
            <EditIcon size={13} color={colors.textSecondary} strokeWidth={2.2} />
            <Text
              style={[
                styles.sfText,
                { color: colors.textSecondary },
              ]}
              className="text-xs font-semibold ml-1.5"
            >
              Edit
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Horizontal Subject Switcher Carousel */}
      <View className="py-2.5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
        >
          {subjects.map((s) => {
            const isActive = s.id === activeSubject.id;
            const activeBg = withHexAlpha(
              s.color,
              isDark ? '29' : '1C',
              isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)'
            );
            const activeBorder = withHexAlpha(
              s.color,
              isDark ? '99' : '80',
              colors.text
            );
            return (
              <TouchableOpacity
                key={s.id}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                onPress={() => {
                  Haptics.selectionAsync();
                  setActiveSubjectId(s.id);
                  setSimAttendDelta(0);
                  setSimSkipDelta(0);
                  setIsLecturesExpanded(false);
                  hasAutoExpandedRef.current = false;
                }}
                style={{
                  borderRadius: 999,
                  borderCurve: 'continuous',
                  backgroundColor: isActive ? activeBg : colors.actionBg,
                  borderWidth: 1.5,
                  borderColor: isActive ? activeBorder : 'transparent',
                  maxWidth: 200,
                }}
                className="flex-row items-center px-3.5 py-2 mr-2"
              >
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: s.color,
                    marginRight: 7,
                    flexShrink: 0,
                  }}
                />
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={[
                    styles.sfText,
                    {
                      color: isActive ? colors.text : colors.textSecondary,
                      fontFamily: isActive ? fontFamilyNames.bold : fontFamilyNames.semiBold,
                      letterSpacing: -0.15,
                      flexShrink: 1,
                    },
                  ]}
                  className="text-xs"
                >
                  {s.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content Area */}
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 40 }}
        showsVerticalScrollIndicator={false}
        onScroll={handleContentScroll}
        scrollEventThrottle={32}
      >
        {/* Hero Subject Metric Card */}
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
          className="p-5 my-2"
        >
          {/* Card Header: Subject Name + Target % */}
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center flex-1 pr-2">
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 4.5,
                  backgroundColor: activeSubject.color,
                  marginRight: 8,
                }}
              />
              <Text
                style={[
                  styles.sfText,
                  { letterSpacing: -0.3, color: colors.text },
                ]}
                className="text-[17px] font-bold"
                numberOfLines={1}
              >
                {activeSubject.name}
              </Text>
            </View>
          </View>

          {/* Hero Numbers Row: Large NumberFlow Percentage + Margin */}
          <View className="flex-row items-center justify-between mt-1 mb-2">
            {simTotalHeld === 0 ? (
              <Text
                style={{
                  fontFamily: fontFamilyNames.extraBold,
                  fontSize: 44,
                  fontWeight: '800',
                  color: statusColor,
                  letterSpacing: -1.3,
                }}
              >
                —%
              </Text>
            ) : (
              <NumberFlow
                value={percentage}
                suffix="%"
                format={{ maximumFractionDigits: 1, minimumFractionDigits: 1 }}
                style={{
                  fontFamily: fontFamilyNames.extraBold,
                  fontSize: 44,
                  fontWeight: '800',
                  color: statusColor,
                  letterSpacing: -1.3,
                }}
              />
            )}

            <View className="items-end">
              <Text
                style={[
                  styles.sfText,
                  { color: colors.textDim },
                ]}
                className="text-[10px] font-medium uppercase tracking-wider mb-0.5"
              >
                Status
              </Text>
              <Text
                style={[
                  styles.sfText,
                  { color: statusColor, letterSpacing: -0.2 },
                ]}
                className="text-sm font-bold"
              >
                {marginText}
              </Text>
            </View>
          </View>

          {/* Actionable Advice Sentence */}
          <Text
            style={[
              styles.sfText,
              { color: colors.textSecondary },
            ]}
            className="text-xs font-medium mb-3"
          >
            {adviceCopy}
          </Text>

          {/* Split Goal Pill + Bonus Capsule Progress Bar */}
          <View
            className="my-2.5"
            onLayout={(e) => setBarTrackWidth(e.nativeEvent.layout.width)}
          >
            <ProgressBar
              variant="split-goal"
              value={percentage}
              isZeroState={simTotalHeld === 0}
              target={targetPercentage}
              fillColor={activeSubject?.color || statusColor}
              height={8}
            />

            {simTotalHeld > 0 && targetPercentage > 0 && targetPercentage < 100 && (
              <View className="mt-1.5" style={{ height: 14 }}>
                <Text
                  onLayout={(e) => setTargetLabelWidth(e.nativeEvent.layout.width)}
                  style={[
                    styles.sfText,
                    {
                      position: 'absolute',
                      left:
                        barTrackWidth > 0 && targetLabelWidth > 0
                          ? Math.max(
                              0,
                              Math.min(
                                barTrackWidth - targetLabelWidth,
                                (targetPercentage / 100) * barTrackWidth - targetLabelWidth / 2
                              )
                            )
                          : 0,
                      opacity: barTrackWidth > 0 && targetLabelWidth > 0 ? 1 : 0,
                      color: colors.textDim,
                    },
                  ]}
                  className="text-[10px] font-medium"
                >
                  {targetPercentage}% target
                </Text>
              </View>
            )}
          </View>

          {/* Stat Pillars: Attended, Missed, Total Held */}
          <View
            style={{
              borderTopColor: colors.divider,
            }}
            className="flex-row items-center justify-between pt-4 mt-3 border-t"
          >
            <View className="items-center flex-1">
              <Text style={[styles.sfText, { color: colors.textDim }]} className="text-xs mb-1">
                Attended
              </Text>
              <Text
                style={[
                  styles.sfText,
                  {
                    fontFamily: fontFamilyNames.bold,
                    fontSize: 19,
                    color: colors.text,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              >
                {simAttended}
              </Text>
            </View>

            <View style={{ width: 1, height: 26, backgroundColor: colors.divider }} />

            <View className="items-center flex-1">
              <Text style={[styles.sfText, { color: colors.textDim }]} className="text-xs mb-1">
                Missed
              </Text>
              <Text
                style={[
                  styles.sfText,
                  {
                    fontFamily: fontFamilyNames.bold,
                    fontSize: 19,
                    color: colors.text,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              >
                {simMissed}
              </Text>
            </View>

            <View style={{ width: 1, height: 26, backgroundColor: colors.divider }} />

            <View className="items-center flex-1">
              <Text style={[styles.sfText, { color: colors.textDim }]} className="text-xs mb-1">
                Total Held
              </Text>
              <Text
                style={[
                  styles.sfText,
                  {
                    fontFamily: fontFamilyNames.bold,
                    fontSize: 19,
                    color: colors.text,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              >
                {simTotalHeld}
              </Text>
            </View>
          </View>
        </View>

        {/* Interactive What-If Simulator Card */}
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
          className="p-5 my-2"
        >
          <View className="mb-3">
            <View className="flex-row items-center justify-between">
              <Text
                style={[styles.sfText, { letterSpacing: -0.3, color: colors.text }]}
                className="text-base font-bold"
              >
                What-If Simulation
              </Text>
              {isSimulationActive && (
                <View
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(255, 176, 32, 0.16)'
                      : 'rgba(217, 119, 6, 0.12)',
                    borderRadius: 999,
                  }}
                  className="px-2.5 py-0.5"
                >
                  <Text
                    style={[
                      styles.sfText,
                      { color: colors.statusWarning },
                    ]}
                    className="text-[11px] font-semibold"
                  >
                    +{simAttendDelta} attend, +{simSkipDelta} skip
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.sfText, { color: colors.textMuted }]}
              className="text-xs mt-0.5"
            >
              Test future attendance to see how decisions affect your buffer
            </Text>
          </View>

          <View className="flex-row gap-2.5 mt-1">
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                Haptics.selectionAsync();
                setSimAttendDelta((prev) => prev + 1);
              }}
              style={{
                borderRadius: 14,
                borderCurve: 'continuous',
                backgroundColor: colors.presentBadgeBg,
              }}
              className="flex-1 py-2.5 flex-row items-center justify-center"
            >
              <PlusIcon size={14} color={colors.presentBadgeText} strokeWidth={2.4} />
              <Text
                style={[
                  styles.sfText,
                  { color: colors.presentBadgeText },
                ]}
                className="text-xs font-bold ml-1.5"
              >
                Attend
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                Haptics.selectionAsync();
                setSimSkipDelta((prev) => prev + 1);
              }}
              style={{
                borderRadius: 14,
                borderCurve: 'continuous',
                backgroundColor: colors.absentBadgeBg,
              }}
              className="flex-1 py-2.5 flex-row items-center justify-center"
            >
              <MinusIcon size={14} color={colors.absentBadgeText} strokeWidth={2.4} />
              <Text
                style={[
                  styles.sfText,
                  { color: colors.absentBadgeText },
                ]}
                className="text-xs font-bold ml-1.5"
              >
                Skip
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              Haptics.selectionAsync();
              router.push({
                pathname: '/planner',
                params: {
                  mode: !isBelow ? 'skip' : 'attend',
                  subjectId: activeSubject.id,
                },
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Plan ${activeSubject.name} leave by date`}
            style={{
              borderTopColor: colors.divider,
              borderTopWidth: 1,
            }}
            className="flex-row items-center justify-between pt-3 mt-3.5"
          >
            <View className="flex-row items-center">
              <CalendarPlusIcon size={14} color={colors.textSecondary} strokeWidth={2} />
              <Text
                style={[
                  styles.sfText,
                  { color: colors.textSecondary, letterSpacing: -0.1 },
                ]}
                className="text-xs font-semibold ml-2"
              >
                Plan this by date
              </Text>
            </View>
            <ArrowRightIcon size={14} color={colors.textMuted} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>

        {/* Historical Session Ledger with Quick Correction */}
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
          className="p-5 my-2"
        >
          {/* Header Row: Title + Hint */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center">
              <Text
                style={[styles.sfText, { letterSpacing: -0.3, color: colors.text }]}
                className="text-base font-bold"
              >
                Recent lectures
              </Text>
              <Text
                style={[styles.sfText, { color: colors.textDim }]}
                className="text-xs font-medium ml-1.5"
              >
                ({markedSessions.length})
              </Text>
              {markedSessions.length > COLLAPSED_LECTURES_LIMIT && (
                <TouchableOpacity
                  onPress={handleToggleLectures}
                  hitSlop={10}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isLecturesExpanded
                      ? 'Collapse recent lectures'
                      : 'Expand recent lectures'
                  }
                  className="ml-1.5 p-1"
                >
                  <Reanimated.View style={lecturesChevronStyle}>
                    <ChevronDownIcon
                      size={14}
                      color={colors.textMuted}
                      strokeWidth={2.2}
                    />
                  </Reanimated.View>
                </TouchableOpacity>
              )}
            </View>

            <Text
              style={[styles.sfText, { color: colors.textMuted }]}
              className="text-xs font-medium"
            >
              Tap status to edit
            </Text>
          </View>

          {/* Session Rows */}
          {markedSessions.length === 0 ? (
            <View className="py-6 items-center justify-center">
              <Text style={[styles.sfText, { color: colors.textMuted }]} className="text-xs">
                No marked lectures for this subject yet.
              </Text>
            </View>
          ) : (
            (() => {
              const canCollapseLectures = markedSessions.length > COLLAPSED_LECTURES_LIMIT;
              const visibleLectures =
                canCollapseLectures && !isLecturesExpanded
                  ? markedSessions.slice(0, COLLAPSED_LECTURES_LIMIT)
                  : markedSessions;

              return (
                <>
                  {visibleLectures.map((session, idx) => {
                    const isLast = idx === visibleLectures.length - 1;
                    const status = session.status;

                    return (
                      <View
                        key={session.id}
                        style={{
                          borderBottomColor: colors.divider,
                          borderBottomWidth: isLast ? 0 : 1,
                        }}
                        className="flex-row items-center justify-between py-3"
                      >
                        <View className="flex-1 pr-3">
                          <Text
                            style={[
                              styles.sfText,
                              { color: colors.text, letterSpacing: -0.15 },
                            ]}
                            className="text-sm font-semibold"
                          >
                            {formatSessionLabel(session.date, session.startTime)}
                          </Text>
                          {session.slotId === null && (
                            <Text
                              style={[styles.sfText, { color: colors.textDim }]}
                              className="text-[11px] mt-0.5"
                            >
                              Extra class
                            </Text>
                          )}
                        </View>

                        {/* Quick-Flip Status Pill */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => cycleStatus(session.id, status)}
                          style={{
                            borderRadius: 12,
                            borderCurve: 'continuous',
                            backgroundColor:
                              status === 'present'
                                ? colors.presentBadgeBg
                                : status === 'absent'
                                ? colors.absentBadgeBg
                                : status === 'cancelled'
                                ? colors.cancelledBadgeBg
                                : colors.actionBg,
                          }}
                          className="px-3 py-1.5 items-center justify-center min-w-[76px]"
                        >
                          <Text
                            style={[
                              styles.sfText,
                              {
                                color:
                                  status === 'present'
                                    ? colors.presentBadgeText
                                    : status === 'absent'
                                    ? colors.absentBadgeText
                                    : status === 'cancelled'
                                    ? colors.cancelledBadgeText
                                    : colors.textMuted,
                              },
                            ]}
                            className="text-xs font-bold capitalize"
                          >
                            {status || 'Unmarked'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  {canCollapseLectures && (
                    <Reanimated.View style={lecturesToggleStyle} className="mt-2">
                      <TouchableOpacity
                        activeOpacity={0.85}
                        delayPressIn={0}
                        onPressIn={onLecturesTogglePressIn}
                        onPressOut={onLecturesTogglePressOut}
                        onPress={handleToggleLectures}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isLecturesExpanded
                            ? 'Show fewer lectures'
                            : `Show all ${markedSessions.length} lectures`
                        }
                        style={{
                          backgroundColor: colors.actionBg,
                          borderRadius: 14,
                          borderCurve: 'continuous',
                        }}
                        className="py-2.5 px-3.5 flex-row items-center justify-center"
                      >
                        <Text
                          style={[
                            styles.sfText,
                            {
                              color: colors.textSecondary,
                              fontFamily: fontFamilyNames.semiBold,
                              letterSpacing: -0.1,
                            },
                          ]}
                          className="text-[13px] font-semibold"
                        >
                          {isLecturesExpanded
                            ? 'Show fewer'
                            : `Show all ${markedSessions.length} lectures`}
                        </Text>
                        <Reanimated.View
                          style={[
                            { marginLeft: 6 },
                            lecturesChevronStyle,
                          ]}
                        >
                          <ChevronDownIcon
                            size={14}
                            color={colors.textSecondary}
                            strokeWidth={2.2}
                          />
                        </Reanimated.View>
                      </TouchableOpacity>
                    </Reanimated.View>
                  )}
                </>
              );
            })()
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
    includeFontPadding: false,
  },
});