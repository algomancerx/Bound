import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { CheckIcon } from '../icons';

interface OpenBenefitsProps {
  activeSubjectCount: number;
  isDark: boolean;
  textAccentColor: string;
}

interface BenefitRow {
  key: string;
  title: string;
  freeTag: string;
  a11yLabel: string;
}

/**
 * Babbel #07 + Speak #08 frameless benefits list:
 * Flat rows directly on the open canvas (zero card box, zero table grid),
 * pairing each Bound Pro unlock with what the Free tier currently includes.
 */
export const OpenBenefits: React.FC<OpenBenefitsProps> = ({
  activeSubjectCount,
  isDark,
  textAccentColor,
}) => {
  const { colors } = useTheme();
  const checkBg = isDark ? 'rgba(61, 220, 132, 0.16)' : 'rgba(10, 133, 53, 0.11)';

  const rows: BenefitRow[] = [
    {
      key: 'planner',
      title:
        activeSubjectCount > 1
          ? `Attendance planner · all ${activeSubjectCount} subjects`
          : 'Attendance planner · all subjects',
      freeTag: 'Free: 1',
      a11yLabel:
        activeSubjectCount > 1
          ? `Attendance planner for all ${activeSubjectCount} subjects in Pro; 1 subject in Free`
          : 'Attendance planner for all subjects in Pro; 1 subject in Free',
    },
    {
      key: 'widget-5x2',
      title: 'Today widget · mark in 1 tap',
      freeTag: 'Free: app',
      a11yLabel: 'Today home screen widget with 1-tap marking in Pro; in-app only in Free',
    },
    {
      key: 'widget-2x2',
      title: 'Subject widget · live cutoff',
      freeTag: 'Pro only',
      a11yLabel: 'Subject live cutoff home screen widget in Pro only',
    },
  ];

  return (
    <View style={styles.root}>
      {rows.map((row, idx) => (
        <View
          key={row.key}
          accessible
          accessibilityLabel={row.a11yLabel}
          style={[
            styles.row,
            idx > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.divider,
            },
          ]}
        >
          <View style={styles.left}>
            <View style={[styles.checkCircle, { backgroundColor: checkBg }]}>
              <CheckIcon size={11} color={textAccentColor} strokeWidth={2.9} />
            </View>
            <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
              {row.title}
            </Text>
          </View>

          <Text style={[styles.freeTag, { color: colors.textMuted }]}>
            {row.freeTag}
          </Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 34,
    paddingVertical: 6,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fontFamilyNames.semiBold,
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.1,
    flexShrink: 1,
  },
  freeTag: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 11.5,
    fontWeight: '500',
  },
});
