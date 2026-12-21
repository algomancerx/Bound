import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import {
  PLANS,
  type PlanId,
  type RenewalDateInfo,
  type TrialDateSchedule,
} from '../../domain/paywall';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { BellIcon, CalendarIcon, LockIcon, ZapIcon } from '../icons';
import {
  PAYWALL_ACCENT_DARK,
  PAYWALL_ON_BRIGHT_GREEN,
  SOLID_GREEN_FILL,
} from './AmbientGlow';

interface OpenTimelineProps {
  selectedPlan: PlanId;
  trialSchedule: TrialDateSchedule;
  semesterRenewal: RenewalDateInfo;
  reminderEnabled: boolean;
  reminderBusy: boolean;
  onToggleReminder: (nextValue: boolean) => void;
  isDark: boolean;
  textAccentColor: string;
}

/**
 * Headspace #02 + Cal AI #03 + Calm #04 frameless timeline:
 * Sits directly on the open canvas with zero card border, and folds the
 * real local renewal reminder switch directly onto the Day 5 row so there's
 * no extra divider or bloated toggle section.
 */
export const OpenTimeline: React.FC<OpenTimelineProps> = ({
  selectedPlan,
  trialSchedule,
  semesterRenewal,
  reminderEnabled,
  reminderBusy,
  onToggleReminder,
  isDark,
  textAccentColor,
}) => {
  const { colors } = useTheme();
  const isYearly = selectedPlan === 'yearly';

  const activeNodeBg = isDark ? 'rgba(61, 220, 132, 0.16)' : 'rgba(10, 133, 53, 0.11)';
  const neutralNodeBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(17, 17, 20, 0.06)';
  const railColor = isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(17, 17, 20, 0.11)';

  return (
    <View style={styles.root}>
      <Text style={[styles.eyebrow, { color: colors.textMuted }]}>
        {isYearly ? 'HOW YOUR TRIAL WORKS' : 'HOW BILLING WORKS'}
      </Text>

      <View style={styles.list}>
        {/* Row 1 */}
        <View style={styles.row}>
          <View style={styles.railCol}>
            <View style={[styles.node, { backgroundColor: activeNodeBg }]}>
              {isYearly ? (
                <LockIcon size={12} color={textAccentColor} strokeWidth={2.3} />
              ) : (
                <ZapIcon size={12} color={textAccentColor} />
              )}
            </View>
            <View style={[styles.rail, { backgroundColor: railColor }]} />
          </View>
          <View style={[styles.content, styles.contentGap]}>
            <View style={styles.inlineHeader}>
              <Text style={[styles.stepTitle, { color: colors.text }]}>Today</Text>
              <Text style={[styles.priceTag, styles.tabular, { color: textAccentColor }]}>
                {isYearly ? '₹0 due' : PLANS.semester.price}
              </Text>
            </View>
            <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
              {isYearly
                ? 'Full Pro access · no charge today'
                : 'Instant access for 6 months'}
            </Text>
          </View>
        </View>

        {/* Row 2 — with Calm inline reminder switch on Yearly */}
        <View style={styles.row}>
          <View style={styles.railCol}>
            <View style={[styles.node, { backgroundColor: neutralNodeBg }]}>
              {isYearly ? (
                <BellIcon size={12} color={colors.textSecondary} strokeWidth={2} />
              ) : (
                <LockIcon size={12} color={colors.textSecondary} strokeWidth={2} />
              )}
            </View>
            <View style={[styles.rail, { backgroundColor: railColor }]} />
          </View>
          {isYearly ? (
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={reminderBusy}
              onPress={() => onToggleReminder(!reminderEnabled)}
              accessibilityRole="switch"
              accessibilityLabel={`Day ${trialSchedule.reminderDayNumber}, ${trialSchedule.reminderShort}: Remind me 2 days before billing`}
              accessibilityState={{ checked: reminderEnabled, busy: reminderBusy }}
              style={[styles.content, styles.contentGap, styles.reminderContentRow, styles.reminderRowHit]}
            >
              <View style={styles.reminderTextBlock}>
                <Text style={[styles.stepTitle, styles.tabular, { color: colors.text }]}>
                  {`Day ${trialSchedule.reminderDayNumber} · ${trialSchedule.reminderShort}`}
                </Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Remind me 2 days before billing
                </Text>
              </View>
              <Switch
                accessible={false}
                importantForAccessibility="no"
                value={reminderEnabled}
                disabled={reminderBusy}
                onValueChange={onToggleReminder}
                trackColor={{
                  false: isDark ? '#32343D' : '#D5D6DC',
                  true: isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL,
                }}
                thumbColor={isDark && reminderEnabled ? PAYWALL_ON_BRIGHT_GREEN : '#FFFFFF'}
                style={styles.compactSwitch}
              />
            </TouchableOpacity>
          ) : (
            <View style={[styles.content, styles.contentGap, styles.reminderRowHit]}>
              <View style={styles.reminderTextBlock}>
                <Text style={[styles.stepTitle, styles.tabular, { color: colors.text }]}>
                  6 months included
                </Text>
                <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                  Planner & both home widgets
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Row 3 */}
        <View style={styles.row}>
          <View style={styles.railCol}>
            <View style={[styles.node, { backgroundColor: neutralNodeBg }]}>
              <CalendarIcon size={12} color={colors.textSecondary} strokeWidth={2} />
            </View>
          </View>
          <View style={styles.content}>
            <Text style={[styles.stepTitle, styles.tabular, { color: colors.text }]}>
              {isYearly ? trialSchedule.chargeDateShort : semesterRenewal.labelShort}
            </Text>
            <Text style={[styles.stepSub, styles.tabular, { color: colors.textSecondary }]}>
              {isYearly
                ? `${PLANS.yearly.price}/yr starts unless cancelled`
                : `Renews at ${PLANS.semester.price} unless cancelled`}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  eyebrow: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.75,
    marginBottom: 10,
  },
  list: {
    minHeight: 122,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  railCol: {
    width: 24,
    alignItems: 'center',
  },
  node: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: {
    width: 1.5,
    flex: 1,
    minHeight: 12,
    marginVertical: 2,
    borderRadius: 1,
  },
  content: {
    flex: 1,
    paddingTop: 1,
  },
  contentGap: {
    paddingBottom: 9,
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reminderContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reminderRowHit: {
    minHeight: 48,
    justifyContent: 'center',
  },
  reminderTextBlock: {
    flex: 1,
  },
  compactSwitch: {
    transform: [{ scale: 0.88 }],
  },
  stepTitle: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  priceTag: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 12.5,
    fontWeight: '700',
  },
  stepSub: {
    fontFamily: fontFamilyNames.regular,
    fontSize: 12,
    marginTop: 1,
    lineHeight: 16,
  },
});
