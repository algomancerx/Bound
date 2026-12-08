import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { Haptics } from '../../utils/haptics';
import { BellIcon, CalendarSparklesIcon } from '../icons';
import { onboardingStyles } from './constants';

interface StepAlertsProps {
  targetPct: number;
  width: number;
  enableReminders: boolean;
  enableSundayDigest: boolean;
  onToggleReminders: (val: boolean) => void;
  onToggleSundayDigest: (val: boolean) => void;
}

/** Onboarding Step 4: Smart alert preview and notification preference toggles. */
export const StepAlerts: React.FC<StepAlertsProps> = ({
  targetPct,
  width,
  enableReminders,
  enableSundayDigest,
  onToggleReminders,
  onToggleSundayDigest,
}) => {
  const { colors, isDark } = useTheme();
  const [previewAlertMode, setPreviewAlertMode] = useState<'safe' | 'warning'>('safe');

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
          Never drop by surprise.{'\n'}Get smart alerts.
        </Text>
        <Text
          style={[
            onboardingStyles.sfText,
            onboardingStyles.editorialSubtitle,
            { color: colors.textSecondary },
          ]}
        >
          Timely heads-up reminders right before class with your live skip bank.
        </Text>
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        {/* Hero Section: Simulated Native Heads-Up Alert */}
        <View className="items-center my-2">
          {/* Background Subtle Glowing Rings */}
          <View
            style={{
              position: 'absolute',
              top: -16,
              alignSelf: 'center',
              width: Math.min(300, width - 64),
              height: 140,
              opacity: isDark ? 0.30 : 0.18,
            }}
            pointerEvents="none"
          >
            <Svg width="100%" height="100%" viewBox="0 0 300 140">
              <Circle
                cx="150"
                cy="70"
                r="65"
                stroke={previewAlertMode === 'safe' ? colors.statusSafe : colors.statusWarning}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
              />
              <Circle
                cx="150"
                cy="70"
                r="48"
                stroke={previewAlertMode === 'safe' ? colors.statusSafe : colors.statusWarning}
                strokeWidth={1}
                strokeOpacity={0.6}
                fill="none"
              />
            </Svg>
          </View>

          {/* Static Heads-Up Notification Preview Card */}
          <View
            accessible={true}
            accessibilityRole="summary"
            accessibilityLabel={`Smart alert preview for ${
              previewAlertMode === 'safe' ? 'Physics, PHY 101' : 'Calculus, MAT 102'
            }. ${
              previewAlertMode === 'safe'
                ? 'You have 4 skips banked. Safe to take a break today.'
                : `Current attendance is 74 percent, cutoff is ${targetPct} percent. Attendance required today.`
            }`}
            style={[
              onboardingStyles.cardShadow,
              {
                width: Math.min(320, width - 48),
                backgroundColor: isDark ? '#1C1D24' : '#FFFFFF',
                borderColor:
                  previewAlertMode === 'safe'
                    ? isDark
                      ? 'rgba(61, 220, 132, 0.35)'
                      : 'rgba(13, 138, 51, 0.3)'
                    : isDark
                    ? 'rgba(255, 176, 32, 0.35)'
                    : 'rgba(217, 119, 6, 0.3)',
                borderWidth: 1.5,
                borderRadius: 22,
                borderCurve: 'continuous',
                padding: 14,
              },
            ]}
          >
            {/* Header Row */}
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-2">
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    backgroundColor:
                      previewAlertMode === 'safe' ? colors.statusSafe : colors.statusWarning,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <BellIcon
                    size={14}
                    color={previewAlertMode === 'safe' ? '#06210F' : '#2D1600'}
                    strokeWidth={2.4}
                  />
                </View>
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.extraBold,
                    { color: colors.textSecondary, fontFamily: fontFamilyNames.extraBold },
                  ]}
                  className="text-[11px] font-extrabold tracking-wider uppercase"
                >
                  Bound · Smart Alert
                </Text>
              </View>

              <Text
                style={[
                  onboardingStyles.sfText,
                  onboardingStyles.semiBold,
                  { color: colors.textSecondary, fontFamily: fontFamilyNames.semiBold },
                ]}
                className="text-[11px] font-semibold"
              >
                15m before class
              </Text>
            </View>

            {/* Content Body */}
            <View className="my-1">
              <Text
                style={[
                  onboardingStyles.sfText,
                  onboardingStyles.extraBold,
                  { color: colors.text, fontFamily: fontFamilyNames.extraBold },
                ]}
                className="text-base font-extrabold mb-0.5"
              >
                {previewAlertMode === 'safe' ? 'Physics · PHY101' : 'Calculus · MAT102'}
              </Text>
              <Text
                style={[
                  onboardingStyles.sfText,
                  onboardingStyles.medium,
                  { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
                ]}
                className="text-xs leading-4"
              >
                {previewAlertMode === 'safe'
                  ? 'You have 4 skips banked. Safe to take a break today!'
                  : `Current attendance is 74% (cutoff: ${targetPct}%). Attendance required today!`}
              </Text>
            </View>

            {/* Status Pill Tag */}
            <View className="flex-row items-center justify-between gap-2 mt-2 pt-2 border-t border-black/5 dark:border-white/10">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor:
                      previewAlertMode === 'safe' ? colors.statusSafe : colors.statusWarning,
                  }}
                />
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.bold,
                    onboardingStyles.tabular,
                    {
                      color:
                        previewAlertMode === 'safe' ? colors.statusSafe : colors.statusWarning,
                      fontFamily: fontFamilyNames.bold,
                    },
                  ]}
                  className="text-[11px] font-bold"
                >
                  {previewAlertMode === 'safe' ? 'Safe Status (+4 Skips)' : 'Risk: Must Attend'}
                </Text>
              </View>

              <Text
                style={[
                  onboardingStyles.sfText,
                  onboardingStyles.medium,
                  { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
                ]}
                className="text-[11px] font-medium flex-shrink text-right"
                numberOfLines={1}
              >
                Tap preview below to test
              </Text>
            </View>
          </View>

          {/* Interactive Mode Switcher Chips */}
          <View
            accessibilityRole="tablist"
            className="flex-row items-center justify-center gap-2 mt-3 mb-1"
          >
            <TouchableOpacity
              accessible={true}
              accessibilityRole="tab"
              accessibilityLabel="Safe Day preview alert"
              accessibilityState={{ selected: previewAlertMode === 'safe' }}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              activeOpacity={0.7}
              onPress={() => {
                Haptics.selectionAsync();
                setPreviewAlertMode('safe');
              }}
              style={{
                backgroundColor:
                  previewAlertMode === 'safe'
                    ? isDark
                      ? 'rgba(61, 220, 132, 0.18)'
                      : 'rgba(13, 138, 51, 0.12)'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : 'rgba(0, 0, 0, 0.04)',
                borderColor: previewAlertMode === 'safe' ? colors.statusSafe : 'transparent',
                borderWidth: 1,
                borderRadius: 999,
              }}
              className="px-3 py-1.5"
            >
              <Text
                style={[
                  onboardingStyles.sfText,
                  previewAlertMode === 'safe'
                    ? onboardingStyles.extraBold
                    : onboardingStyles.semiBold,
                  {
                    color:
                      previewAlertMode === 'safe' ? colors.statusSafe : colors.textSecondary,
                    fontWeight: previewAlertMode === 'safe' ? '800' : '600',
                    fontFamily:
                      previewAlertMode === 'safe'
                        ? fontFamilyNames.extraBold
                        : fontFamilyNames.semiBold,
                  },
                ]}
                className="text-xs"
              >
                Safe Day Preview
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessible={true}
              accessibilityRole="tab"
              accessibilityLabel="Close Call alert preview"
              accessibilityState={{ selected: previewAlertMode === 'warning' }}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              activeOpacity={0.7}
              onPress={() => {
                Haptics.selectionAsync();
                setPreviewAlertMode('warning');
              }}
              style={{
                backgroundColor:
                  previewAlertMode === 'warning'
                    ? isDark
                      ? 'rgba(255, 176, 32, 0.18)'
                      : 'rgba(217, 119, 6, 0.12)'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : 'rgba(0, 0, 0, 0.04)',
                borderColor:
                  previewAlertMode === 'warning' ? colors.statusWarning : 'transparent',
                borderWidth: 1,
                borderRadius: 999,
              }}
              className="px-3 py-1.5"
            >
              <Text
                style={[
                  onboardingStyles.sfText,
                  previewAlertMode === 'warning'
                    ? onboardingStyles.extraBold
                    : onboardingStyles.semiBold,
                  {
                    color:
                      previewAlertMode === 'warning'
                        ? colors.statusWarning
                        : colors.textSecondary,
                    fontWeight: previewAlertMode === 'warning' ? '800' : '600',
                    fontFamily:
                      previewAlertMode === 'warning'
                        ? fontFamilyNames.extraBold
                        : fontFamilyNames.semiBold,
                  },
                ]}
                className="text-xs"
              >
                Close Call Alert
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Preferences Setting Card with Full-Width Tappable Rows */}
        <View
          style={[
            onboardingStyles.cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
              borderWidth: 1,
              borderRadius: 20,
              borderCurve: 'continuous',
              overflow: 'hidden',
            },
          ]}
          className="my-2"
        >
          {/* Row 1: Pre-Lecture Heads-Up */}
          <TouchableOpacity
            accessible={true}
            accessibilityRole="switch"
            accessibilityLabel="Pre-lecture alerts"
            accessibilityHint="Toggles 5 or 15 minute advance notifications before classes start"
            accessibilityState={{ checked: enableReminders }}
            activeOpacity={0.7}
            onPress={() => onToggleReminders(!enableReminders)}
            style={{ width: '100%', minHeight: 56 }}
            className="flex-row items-center justify-between px-4 py-3.5"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-3">
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: enableReminders
                    ? isDark
                      ? 'rgba(61, 220, 132, 0.15)'
                      : 'rgba(13, 138, 51, 0.12)'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(0, 0, 0, 0.06)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BellIcon
                  size={17}
                  color={enableReminders ? colors.statusSafe : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
              <View className="flex-1">
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.bold,
                    { color: colors.text, fontFamily: fontFamilyNames.bold },
                  ]}
                  className="text-sm font-bold mb-0.5"
                >
                  Pre-Lecture Alerts
                </Text>
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.medium,
                    { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
                  ]}
                  className="text-xs leading-4"
                >
                  Reminders 5 or 15 minutes before class starts.
                </Text>
              </View>
            </View>

            <Switch
              accessible={false}
              importantForAccessibility="no"
              value={enableReminders}
              onValueChange={onToggleReminders}
              trackColor={{
                false: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                true: colors.statusSafe,
              }}
              thumbColor="#FFFFFF"
            />
          </TouchableOpacity>

          {/* Divider */}
          <View className="h-px bg-black/5 dark:bg-white/10 mx-4" />

          {/* Row 2: Sunday Weekly Summary */}
          <TouchableOpacity
            accessible={true}
            accessibilityRole="switch"
            accessibilityLabel="Sunday weekly summary"
            accessibilityHint="Toggles a 7 PM weekly overview of upcoming schedule"
            accessibilityState={{ checked: enableSundayDigest }}
            activeOpacity={0.7}
            onPress={() => onToggleSundayDigest(!enableSundayDigest)}
            style={{ width: '100%', minHeight: 56 }}
            className="flex-row items-center justify-between px-4 py-3.5"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-3">
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: enableSundayDigest
                    ? isDark
                      ? 'rgba(30, 155, 255, 0.15)'
                      : 'rgba(30, 155, 255, 0.12)'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(0, 0, 0, 0.06)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CalendarSparklesIcon
                  size={17}
                  color={enableSundayDigest ? '#1E9BFF' : colors.textSecondary}
                  strokeWidth={2.2}
                />
              </View>
              <View className="flex-1">
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.bold,
                    { color: colors.text, fontFamily: fontFamilyNames.bold },
                  ]}
                  className="text-sm font-bold mb-0.5"
                >
                  Sunday Weekly Summary
                </Text>
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.medium,
                    { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
                  ]}
                  className="text-xs leading-4"
                >
                  Calm 7 PM weekly overview of upcoming schedule.
                </Text>
              </View>
            </View>

            <Switch
              accessible={false}
              importantForAccessibility="no"
              value={enableSundayDigest}
              onValueChange={onToggleSundayDigest}
              trackColor={{
                false: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                true: colors.statusSafe,
              }}
              thumbColor="#FFFFFF"
            />
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};
