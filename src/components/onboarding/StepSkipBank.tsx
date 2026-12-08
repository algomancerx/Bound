import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Svg, { Path, Line } from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate,
  useReducedMotion,
} from 'react-native-reanimated';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { Haptics } from '../../utils/haptics';
import { CheckIcon } from '../icons';
import { PREVIEW_COURSES, onboardingStyles } from './constants';

interface TicketShapeProps {
  width: number;
  height: number;
  color: string;
  notchX: number;
  notchRadius?: number;
  cornerRadius?: number;
}

const TicketShape: React.FC<TicketShapeProps> = ({
  width,
  height,
  color,
  notchX,
  notchRadius = 9,
  cornerRadius = 16,
}) => {
  const d = `
    M 0 ${cornerRadius}
    A ${cornerRadius} ${cornerRadius} 0 0 1 ${cornerRadius} 0
    L ${notchX - notchRadius} 0
    A ${notchRadius} ${notchRadius} 0 0 0 ${notchX + notchRadius} 0
    L ${width - cornerRadius} 0
    A ${cornerRadius} ${cornerRadius} 0 0 1 ${width} ${cornerRadius}
    L ${width} ${height - cornerRadius}
    A ${cornerRadius} ${cornerRadius} 0 0 1 ${width - cornerRadius} ${height}
    L ${notchX + notchRadius} ${height}
    A ${notchRadius} ${notchRadius} 0 0 0 ${notchX - notchRadius} ${height}
    L ${cornerRadius} ${height}
    A ${cornerRadius} ${cornerRadius} 0 0 1 0 ${height - cornerRadius}
    Z
  `;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Path d={d} fill={color} />
      <Line
        x1={notchX}
        y1={notchRadius + 2}
        x2={notchX}
        y2={height - notchRadius - 2}
        stroke="rgba(255, 255, 255, 0.35)"
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
    </Svg>
  );
};

interface StepSkipBankProps {
  targetPct: number;
  width: number;
}

/** Onboarding Step 3: Interactive skip-bank ticket preview. */
export const StepSkipBank: React.FC<StepSkipBankProps> = ({ targetPct, width }) => {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const [selectedCourseIdx, setSelectedCourseIdx] = useState<number>(0);
  const ticketAnim = useSharedValue(1);

  const ticketWidth = Math.min(290, width - 48);
  const ticketHeight = 96;
  const notchX = Math.round(ticketWidth * 0.70);
  const activeCourse = PREVIEW_COURSES[selectedCourseIdx];
  const nextCourse = PREVIEW_COURSES[(selectedCourseIdx + 1) % PREVIEW_COURSES.length];

  const handleSelectCourse = (idx: number) => {
    if (idx === selectedCourseIdx) return;
    Haptics.selectionAsync();
    setSelectedCourseIdx(idx);

    if (reducedMotion) {
      ticketAnim.value = 1;
      return;
    }

    ticketAnim.value = 0;
    ticketAnim.value = withSpring(1, { damping: 14, stiffness: 180, mass: 0.75 });
  };

  const bgCardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(ticketAnim.value, [0, 1], [-6, 0]) },
      { scale: interpolate(ticketAnim.value, [0, 1], [0.98, 1]) },
      { rotate: `${interpolate(ticketAnim.value, [0, 1], [1.5, 3.5])}deg` },
    ],
  }));

  const activeCardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ticketAnim.value, [0, 1], [0.7, 1]),
    transform: [
      { translateY: interpolate(ticketAnim.value, [0, 1], [14, 0]) },
      { scale: interpolate(ticketAnim.value, [0, 1], [0.93, 1]) },
      { rotate: `${interpolate(ticketAnim.value, [0, 1], [-3, 0])}deg` },
    ],
  }));

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 12, paddingBottom: 12 }}
      className="px-6"
    >
      {/* Editorial Header */}
      <View className="mb-4">
        <Text
          style={[onboardingStyles.sfText, onboardingStyles.editorialTitle, { color: colors.text }]}
          className="mb-2"
        >
          Know your safe{'\n'}absence buffer.
        </Text>
        <Text
          style={[
            onboardingStyles.sfText,
            onboardingStyles.editorialSubtitle,
            { color: colors.textSecondary },
          ]}
        >
          Every course shows how many lectures you can miss before you drop below your cutoff.
        </Text>
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        {/* Example Preview Label */}
        <View
          accessible={true}
          accessibilityRole="text"
          accessibilityLabel="Example preview"
          style={{
            backgroundColor: isDark
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(0, 0, 0, 0.05)',
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.14)'
              : 'rgba(0, 0, 0, 0.08)',
            borderWidth: 1,
            borderRadius: 999,
          }}
          className="self-center px-3 py-1 mb-3"
        >
          <Text
            style={[
              onboardingStyles.sfText,
              onboardingStyles.extraBold,
              {
                color: colors.textSecondary,
                fontFamily: fontFamilyNames.extraBold,
                letterSpacing: 1.1,
              },
            ]}
            className="text-[11px] font-extrabold uppercase"
          >
            Example Preview
          </Text>
        </View>

        {/* Stacked Interactive Ticket Showcase */}
        <View className="items-center my-2">
          {/* Background Angled Card */}
          <Animated.View
            accessible={false}
            importantForAccessibility="no"
            style={[
              {
                position: 'absolute',
                top: -6,
                width: ticketWidth - 8,
                height: ticketHeight,
                opacity: isDark ? 0.45 : 0.35,
                borderRadius: 14,
                backgroundColor: nextCourse.color,
              },
              bgCardStyle,
            ]}
            className="p-3 justify-between"
          >
            <Text
              style={[
                onboardingStyles.sfText,
                onboardingStyles.bold,
                {
                  color: 'rgba(255, 255, 255, 0.9)',
                  fontFamily: fontFamilyNames.bold,
                },
              ]}
              className="text-[11px] font-extrabold tracking-widest text-right"
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {nextCourse.code} · {nextCourse.name.toUpperCase()}
            </Text>
          </Animated.View>

          {/* Main Active Ticket with Perforated Notches */}
          <Animated.View
            accessible={true}
            accessibilityRole="summary"
            accessibilityLabel={`${activeCourse.name}, code ${activeCourse.code}, schedule ${activeCourse.days}, buffer ${activeCourse.classes.replace('+', '')}, attendance ${activeCourse.pct}, status ${activeCourse.statusText}`}
            style={[
              {
                width: ticketWidth,
                height: ticketHeight,
                shadowColor: activeCourse.color,
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: isDark ? 0.35 : 0.22,
                shadowRadius: 12,
                elevation: 5,
              },
              activeCardStyle,
            ]}
          >
            <TicketShape
              width={ticketWidth}
              height={ticketHeight}
              color={activeCourse.color}
              notchX={notchX}
              notchRadius={7.5}
              cornerRadius={14}
            />

            {/* Ticket Content Overlay */}
            <View
              style={StyleSheet.absoluteFill}
              className="flex-row items-center px-2"
            >
              {/* Left Body: Subject info and buffer count */}
              <View style={{ width: notchX - 16 }} className="justify-center py-1.5">
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.bold,
                    {
                      color: 'rgba(255, 255, 255, 0.85)',
                      letterSpacing: 0.4,
                      fontFamily: fontFamilyNames.bold,
                    },
                  ]}
                  className="text-[11px] font-extrabold uppercase mb-0.5"
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {activeCourse.code} · {activeCourse.days}
                </Text>

                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.extraBold,
                    onboardingStyles.tabular,
                    { color: '#FFFFFF', fontFamily: fontFamilyNames.extraBold },
                  ]}
                  className="text-[22px] font-black leading-6"
                >
                  {activeCourse.classes}
                </Text>

                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.semiBold,
                    {
                      color: 'rgba(255, 255, 255, 0.8)',
                      fontFamily: fontFamilyNames.semiBold,
                    },
                  ]}
                  className="text-[11px] font-semibold mt-0.5"
                >
                  Safe above {targetPct}%
                </Text>
              </View>

              {/* Right Stub: Percentage & Status badge */}
              <View
                style={{ width: ticketWidth - notchX - 8 }}
                className="items-center justify-center pl-2"
              >
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.extraBold,
                    onboardingStyles.tabular,
                    { color: '#FFFFFF', fontFamily: fontFamilyNames.extraBold },
                  ]}
                  className="text-xl font-black mb-0.5"
                >
                  {activeCourse.pct}
                </Text>

                <View
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.25)',
                    borderRadius: 999,
                  }}
                  className="px-2 py-0.5"
                >
                  <Text
                    style={[
                      onboardingStyles.sfText,
                      onboardingStyles.bold,
                      { color: '#FFFFFF', fontFamily: fontFamilyNames.bold },
                    ]}
                    className="text-[11px] font-extrabold tracking-wider"
                  >
                    {activeCourse.statusText}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>

          {/* Free-Floating Status Pill */}
          <View
            accessible={true}
            accessibilityRole="text"
            accessibilityLabel={`Buffer ready: ${activeCourse.classes.replace('+', '').replace('Classes', 'Skips').trim()}`}
            style={{
              backgroundColor: isDark ? '#062612' : '#0B4722',
              borderColor: isDark ? 'rgba(61, 220, 132, 0.4)' : 'rgba(61, 220, 132, 0.5)',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.15,
              shadowRadius: 4,
              elevation: 2,
            }}
            className="self-center mt-4 mb-1 px-3.5 py-1.5 rounded-full border flex-row items-center gap-1.5"
          >
            <CheckIcon size={12} color="#3DDC84" strokeWidth={3} />
            <Text
              style={[
                onboardingStyles.sfText,
                onboardingStyles.bold,
                { color: '#3DDC84', fontFamily: fontFamilyNames.bold },
              ]}
              className="text-[11px] font-bold"
            >
              Buffer Ready ({activeCourse.classes.replace('+', '').replace('Classes', 'Skips').trim()})
            </Text>
          </View>
        </View>

        {/* Interactive Subject Chips Selector */}
        <View
          accessible={true}
          accessibilityRole="tablist"
          accessibilityLabel="Preview course selector"
          className="flex-row items-center justify-center gap-2.5 mt-3 mb-3"
        >
          {PREVIEW_COURSES.map((course, idx) => {
            const isSelected = selectedCourseIdx === idx;
            return (
              <TouchableOpacity
                key={course.id}
                accessible={true}
                accessibilityRole="tab"
                accessibilityLabel={`${course.name}, ${course.code}`}
                accessibilityHint="Shows skip buffer calculation for this course"
                accessibilityState={{ selected: isSelected }}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                activeOpacity={0.7}
                onPress={() => handleSelectCourse(idx)}
                style={{
                  backgroundColor: isSelected
                    ? isDark
                      ? `${course.color}30`
                      : `${course.color}18`
                    : isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : 'rgba(0, 0, 0, 0.04)',
                  borderColor: isSelected ? course.color : 'transparent',
                  borderWidth: 1.5,
                  borderRadius: 999,
                }}
                className="px-3.5 py-1.5"
              >
                <Text
                  style={[
                    onboardingStyles.sfText,
                    isSelected ? onboardingStyles.extraBold : onboardingStyles.semiBold,
                    {
                      color: isSelected ? course.color : colors.textSecondary,
                      fontWeight: isSelected ? '800' : '600',
                      fontFamily: isSelected
                        ? fontFamilyNames.extraBold
                        : fontFamilyNames.semiBold,
                    },
                  ]}
                  className="text-xs"
                >
                  {course.code}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Student Explanation Note */}
        <View className="mt-2 px-3">
          <Text
            style={[
              onboardingStyles.sfText,
              onboardingStyles.medium,
              { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
            ]}
            className="text-xs text-center leading-4"
          >
            Example preview — tap a sample course above to see how Bound calculates your safe skips.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};
