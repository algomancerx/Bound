import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  ORDERED_PLANS,
  type PlanId,
  type SubscriptionPlan,
} from '../../domain/paywall';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { CheckIcon } from '../icons';
import {
  PAYWALL_ACCENT_DARK,
  PAYWALL_ON_BRIGHT_GREEN,
  SOLID_GREEN_FILL,
  SPRING_PRESS,
} from './AmbientGlow';

interface PlanRowCardProps {
  plan: SubscriptionPlan;
  selected: boolean;
  onPress: () => void;
  isDark: boolean;
  textAccentColor: string;
  reducedMotion: boolean;
}

const PlanRowCard: React.FC<PlanRowCardProps> = ({
  plan,
  selected,
  onPress,
  isDark,
  textAccentColor,
  reducedMotion,
}) => {
  const { colors } = useTheme();
  const pressScale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const selectedBg = isDark ? 'rgba(61, 220, 132, 0.10)' : 'rgba(10, 133, 53, 0.06)';
  const selectedBorder = isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL;
  const badgeFill = isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL;
  const badgeText = isDark ? PAYWALL_ON_BRIGHT_GREEN : '#FFFFFF';
  const radioFill = isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL;
  const radioCheck = isDark ? PAYWALL_ON_BRIGHT_GREEN : '#FFFFFF';
  const unselectedRing = isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(0, 0, 0, 0.24)';

  const billingSubline =
    plan.trialDays > 0
      ? `${plan.trialDays} days free · ${plan.price}${plan.periodSuffix}`
      : `Billed ${plan.price} every ${plan.durationMonths} months`;

  return (
    <Animated.View style={[styles.rowWrap, animStyle]}>
      <TouchableOpacity
        activeOpacity={0.9}
        delayPressIn={0}
        onPressIn={() => {
          if (!reducedMotion) pressScale.set(withSpring(0.985, SPRING_PRESS));
        }}
        onPressOut={() => {
          if (!reducedMotion) pressScale.set(withSpring(1, SPRING_PRESS));
        }}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        accessibilityLabel={[
          plan.name,
          plan.situationLabel,
          `${plan.monthlyPriceLabel} per month`,
          billingSubline,
          plan.badge,
        ]
          .filter(Boolean)
          .join(', ')}
        style={[
          styles.card,
          {
            backgroundColor: selected ? selectedBg : colors.card,
            borderColor: selected ? selectedBorder : colors.cardBorder,
          },
        ]}
      >
        {plan.badge && (
          <View style={[styles.floatingBadge, { backgroundColor: badgeFill }]}>
            <Text style={[styles.floatingBadgeText, { color: badgeText }]}>
              {plan.badge.toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.leftGroup}>
          <View
            style={[
              styles.radio,
              {
                borderColor: selected ? radioFill : unselectedRing,
                backgroundColor: selected ? radioFill : 'transparent',
              },
            ]}
          >
            {selected && <CheckIcon size={11} color={radioCheck} strokeWidth={3} />}
          </View>

          <View style={styles.titleBlock}>
            <View style={styles.nameRow}>
              <Text style={[styles.planName, { color: colors.text }]}>{plan.name}</Text>
              <Text style={[styles.situationDot, { color: colors.textMuted }]}>·</Text>
              <Text style={[styles.situationLabel, { color: colors.textMuted }]}>
                {plan.situationLabel}
              </Text>
            </View>

            <View style={styles.sublineRow}>
              <Text
                numberOfLines={1}
                style={[
                  styles.sublineText,
                  styles.tabular,
                  { color: selected ? textAccentColor : colors.textSecondary },
                ]}
              >
                {billingSubline}
                {plan.originalPrice ? (
                  <Text
                    style={{
                      color: colors.textMuted,
                      textDecorationLine: 'line-through',
                    }}
                  >
                    {`  ${plan.originalPrice}`}
                  </Text>
                ) : null}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.priceCol}>
          <View style={styles.monthlyRow}>
            <Text style={[styles.monthlyPrice, styles.tabular, { color: colors.text }]}>
              {plan.monthlyPriceLabel}
            </Text>
            <Text style={[styles.monthlySuffix, { color: colors.textMuted }]}>/mo</Text>
          </View>
          <Text style={[styles.originalPrice, styles.tabular, { color: colors.textMuted }]}>
            {plan.weeklyEquivalent}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

interface PlanSelectorProps {
  selectedPlan: PlanId;
  onSelectPlan: (planId: PlanId) => void;
  isDark: boolean;
  textAccentColor: string;
  reducedMotion: boolean;
}

/**
 * Duolingo #01 + Babbel #07 + Peloton #09 + Remini #10:
 * Stacked vertical radio cards anchored with Full Year first,
 * per-month price as the dominant number, and situation-based labels.
 */
export const PlanSelector: React.FC<PlanSelectorProps> = ({
  selectedPlan,
  onSelectPlan,
  isDark,
  textAccentColor,
  reducedMotion,
}) => {
  return (
    <View accessibilityRole="radiogroup" style={styles.group}>
      {ORDERED_PLANS.map((plan) => (
        <PlanRowCard
          key={plan.id}
          plan={plan}
          selected={selectedPlan === plan.id}
          onPress={() => onSelectPlan(plan.id)}
          isDark={isDark}
          textAccentColor={textAccentColor}
          reducedMotion={reducedMotion}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 9,
    paddingTop: 6,
  },
  rowWrap: {
    overflow: 'visible',
  },
  card: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    position: 'relative',
    overflow: 'visible',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  floatingBadge: {
    position: 'absolute',
    top: -10,
    right: 14,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderCurve: 'continuous',
    zIndex: 4,
  },
  floatingBadgeText: {
    fontFamily: fontFamilyNames.extraBold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.45,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minWidth: 0,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  planName: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  situationDot: {
    fontSize: 13,
  },
  situationLabel: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 12.5,
  },
  sublineRow: {
    marginTop: 2.5,
  },
  sublineText: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 11.5,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  monthlyRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  monthlyPrice: {
    fontFamily: fontFamilyNames.extraBold,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  monthlySuffix: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 11.5,
  },
  originalPrice: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 10.5,
    marginTop: 1,
  },
});
