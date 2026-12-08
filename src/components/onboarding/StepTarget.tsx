import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  interpolate,
  runOnJS,
  useReducedMotion,
} from 'react-native-reanimated';
import { NumberFlow } from 'number-flow-react-native';
import { useTheme } from '../../utils/theme';
import { fontFamilyNames } from '../../utils/typography';
import { Haptics } from '../../utils/haptics';
import { PlusIcon, MinusIcon } from '../icons';
import { PressableScale } from './PressableScale';
import {
  PRESET_TIERS,
  getRequirementLabel,
  onboardingStyles,
} from './constants';

interface StepTargetProps {
  targetPct: number;
  onChangeTargetPct: (pct: number) => void;
}

/** Onboarding Step 2: Minimum attendance requirement stepper and preset chips. */
export const StepTarget: React.FC<StepTargetProps> = ({
  targetPct,
  onChangeTargetPct,
}) => {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const numberScale = useSharedValue(1);
  const labelAnim = useSharedValue(1);

  const requirementLabel = getRequirementLabel(targetPct);
  const [displayedLabel, setDisplayedLabel] = useState<string>(requirementLabel);

  useEffect(() => {
    if (requirementLabel === displayedLabel) return;
    if (reducedMotion) {
      setDisplayedLabel(requirementLabel);
      labelAnim.value = 1;
      return;
    }

    labelAnim.value = withTiming(0, { duration: 90 }, (finished) => {
      if (finished) {
        runOnJS(setDisplayedLabel)(requirementLabel);
        labelAnim.value = withSpring(1, { damping: 15, stiffness: 260, mass: 0.5 });
      }
    });
  }, [requirementLabel, displayedLabel, labelAnim, reducedMotion]);

  const triggerNumberScale = () => {
    if (reducedMotion) return;
    numberScale.value = withSequence(
      withSpring(1.06, { damping: 12, stiffness: 360, mass: 0.4 }),
      withSpring(1, { damping: 14, stiffness: 260, mass: 0.6 })
    );
  };

  const adjustTarget = (delta: number) => {
    const next = Math.min(95, Math.max(50, targetPct + delta));
    if (next !== targetPct) {
      Haptics.selectionAsync();
      triggerNumberScale();
      onChangeTargetPct(next);
    }
  };

  const numberAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: numberScale.value }],
  }));

  const labelAnimatedStyle = useAnimatedStyle(() => ({
    opacity: labelAnim.value,
    transform: [{ translateY: interpolate(labelAnim.value, [0, 1], [4, 0]) }],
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
          Minimum{'\n'}attendance.
        </Text>
        <Text
          style={[
            onboardingStyles.sfText,
            onboardingStyles.editorialSubtitle,
            { color: colors.textSecondary },
          ]}
        >
          Set the percentage your college requires.
        </Text>
      </View>

      <View style={{ flex: 1, justifyContent: 'space-around' }}>
        {/* Stepper Counter Row */}
        <View className="items-center my-6">
          <View className="flex-row items-center justify-between w-full px-2">
            <PressableScale
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Decrease minimum attendance"
              accessibilityHint="Decreases requirement by 1 percent"
              accessibilityState={{ disabled: targetPct <= 50 }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              activeScale={0.88}
              onPress={() => adjustTarget(-1)}
              disabled={targetPct <= 50}
              style={[
                onboardingStyles.circularButton,
                {
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#FFFFFF',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: targetPct <= 50 ? 0.35 : 1,
                },
              ]}
            >
              <MinusIcon size={18} color={colors.text} strokeWidth={2.6} />
            </PressableScale>

            <Animated.View
              accessible={true}
              accessibilityRole="text"
              accessibilityLabel={`Minimum attendance requirement: ${targetPct} percent, ${requirementLabel}`}
              accessibilityLiveRegion="polite"
              style={[
                { alignItems: 'center', justifyContent: 'center' },
                numberAnimatedStyle,
              ]}
            >
              <NumberFlow
                value={targetPct}
                suffix="%"
                style={{
                  fontFamily: fontFamilyNames.extraBold,
                  fontSize: 78,
                  fontWeight: '900',
                  letterSpacing: -2,
                  color: colors.text,
                }}
              />
            </Animated.View>

            <PressableScale
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Increase minimum attendance"
              accessibilityHint="Increases requirement by 1 percent"
              accessibilityState={{ disabled: targetPct >= 95 }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              activeScale={0.88}
              onPress={() => adjustTarget(1)}
              disabled={targetPct >= 95}
              style={[
                onboardingStyles.circularButton,
                {
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#FFFFFF',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: targetPct >= 95 ? 0.35 : 1,
                },
              ]}
            >
              <PlusIcon size={18} color={colors.text} strokeWidth={2.6} />
            </PressableScale>
          </View>

          <Animated.Text
            accessible={true}
            accessibilityRole="text"
            style={[
              onboardingStyles.sfText,
              onboardingStyles.semiBold,
              {
                color: colors.textSecondary,
                fontSize: 15,
                fontWeight: '600',
                fontFamily: fontFamilyNames.semiBold,
                textAlign: 'center',
                marginTop: 14,
              },
              labelAnimatedStyle,
            ]}
          >
            {displayedLabel}
          </Animated.Text>
        </View>

        {/* Preset Attendance Chips Row */}
        <View
          accessible={true}
          accessibilityRole="radiogroup"
          accessibilityLabel="Preset attendance requirement policies"
          className="flex-row items-center justify-between gap-2.5"
        >
          {PRESET_TIERS.map((tier) => {
            const isSelected = targetPct === tier.pct;
            return (
              <PressableScale
                key={tier.pct}
                accessible={true}
                accessibilityRole="radio"
                accessibilityLabel={`${tier.pct} percent, ${tier.label} policy`}
                accessibilityState={{ selected: isSelected }}
                accessibilityHint={`Sets minimum attendance to ${tier.pct} percent`}
                activeScale={0.94}
                containerStyle={{ flex: 1 }}
                onPress={() => {
                  Haptics.selectionAsync();
                  triggerNumberScale();
                  onChangeTargetPct(tier.pct);
                }}
                style={[
                  onboardingStyles.presetCardShadow,
                  {
                    backgroundColor: isSelected
                      ? isDark
                        ? '#FFFFFF'
                        : '#111114'
                      : isDark
                      ? 'rgba(255, 255, 255, 0.06)'
                      : '#FFFFFF',
                    borderColor: isSelected
                      ? 'transparent'
                      : isDark
                      ? 'rgba(255, 255, 255, 0.10)'
                      : 'rgba(0, 0, 0, 0.07)',
                    borderWidth: 1,
                    borderRadius: 16,
                    paddingVertical: 13,
                    paddingHorizontal: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                ]}
              >
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.tabular,
                    isSelected ? onboardingStyles.extraBold : onboardingStyles.bold,
                    {
                      fontSize: 16,
                      fontWeight: isSelected ? '800' : '700',
                      fontFamily: isSelected
                        ? fontFamilyNames.extraBold
                        : fontFamilyNames.bold,
                      color: isSelected
                        ? isDark
                          ? '#111114'
                          : '#FFFFFF'
                        : colors.text,
                      includeFontPadding: false,
                    },
                  ]}
                >
                  {tier.pct}%
                </Text>
                <Text
                  style={[
                    onboardingStyles.sfText,
                    onboardingStyles.semiBold,
                    {
                      fontSize: 11,
                      fontWeight: isSelected ? '700' : '600',
                      fontFamily: fontFamilyNames.semiBold,
                      color: isSelected
                        ? isDark
                          ? 'rgba(17, 17, 20, 0.65)'
                          : 'rgba(255, 255, 255, 0.70)'
                        : colors.textSecondary,
                      marginTop: 3,
                      includeFontPadding: false,
                    },
                  ]}
                >
                  {tier.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
};
