import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useTheme } from '../../utils/theme';
import { onboardingStyles } from './constants';
import { GlideHero } from './GlideHero';

interface StepWelcomeProps {
  width: number;
}

/** Onboarding Step 1: Visual value proposition and safety threshold overview. */
export const StepWelcome: React.FC<StepWelcomeProps> = ({ width }) => {
  const { colors } = useTheme();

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
          Track attendance{'\n'}without the stress.
        </Text>
        <Text
          style={[
            onboardingStyles.sfText,
            onboardingStyles.editorialSubtitle,
            { color: colors.textSecondary },
          ]}
        >
          Stay comfortably above your college attendance requirement with live safe-absence forecasts.
        </Text>
      </View>

      {/* Aerodynamic Paper Plane & Safety Threshold Hero */}
      <View
        accessible={true}
        accessibilityRole="image"
        accessibilityLabel="Illustration: Attendance target with live safe absence buffer forecasting"
        style={{ flex: 1, justifyContent: 'center' }}
      >
        <GlideHero width={width} />
      </View>
    </ScrollView>
  );
};
