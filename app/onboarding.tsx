import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  useReducedMotion,
} from 'react-native-reanimated';
import { toast } from 'sonner-native';
import { useAttendanceStore } from '../src/store/useAttendanceStore';
import { useTheme } from '../src/utils/theme';
import { fontFamilyNames } from '../src/utils/typography';
import { Haptics } from '../src/utils/haptics';
import { requestNotificationPermissions } from '../src/utils/notifications';
import { ChevronLeftIcon, ChevronRightIcon } from '../src/components/icons';
import {
  TOTAL_ONBOARDING_STEPS,
  onboardingStyles,
} from '../src/components/onboarding/constants';
import { StepWelcome } from '../src/components/onboarding/StepWelcome';
import { StepTarget } from '../src/components/onboarding/StepTarget';
import { StepSkipBank } from '../src/components/onboarding/StepSkipBank';
import { StepAlerts } from '../src/components/onboarding/StepAlerts';

interface ProgressDotProps {
  isActive: boolean;
  activeColor: string;
  inactiveColor: string;
  reducedMotion: boolean;
}

const ProgressDot: React.FC<ProgressDotProps> = ({
  isActive,
  activeColor,
  inactiveColor,
  reducedMotion,
}) => {
  const width = useSharedValue(isActive ? 24 : 8);

  useEffect(() => {
    const target = isActive ? 24 : 8;
    width.value = reducedMotion
      ? target
      : withSpring(target, { damping: 16, stiffness: 240, mass: 0.5 });
  }, [isActive, reducedMotion, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: width.value,
    backgroundColor: isActive ? activeColor : inactiveColor,
  }));

  return (
    <Animated.View
      style={[
        {
          height: 8,
          borderRadius: 4,
        },
        animatedStyle,
      ]}
    />
  );
};

export default function OnboardingScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const { completeOnboarding, settings } = useAttendanceStore();

  const [currentStep, setCurrentStep] = useState<number>(0);
  const [targetPct, setTargetPct] = useState<number>(settings.globalTargetPct || 75);
  const [enableReminders, setEnableReminders] = useState<boolean>(false);
  const [enableSundayDigest, setEnableSundayDigest] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const isNavigating = useRef<boolean>(false);

  const goToStep = (nextStep: number) => {
    if (isNavigating.current) return;
    if (nextStep < 0 || nextStep >= TOTAL_ONBOARDING_STEPS || nextStep === currentStep) return;

    isNavigating.current = true;
    setTimeout(() => {
      isNavigating.current = false;
    }, 220);

    Haptics.selectionAsync();
    setCurrentStep(nextStep);
  };

  // Handle Android hardware back within the linear step flow
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (currentStep > 0) {
        goToStep(currentStep - 1);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [currentStep]);

  const handleToggleReminders = async (val: boolean) => {
    Haptics.selectionAsync();
    if (!val) {
      setEnableReminders(false);
      return;
    }

    try {
      const granted = await requestNotificationPermissions();
      if (granted) {
        setEnableReminders(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast.success('Pre-lecture alerts enabled', {
          description: "You'll get live skip bank alerts 5/15 minutes earlier.",
        });
      } else {
        setEnableReminders(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        toast.info('Notification permission not granted', {
          description: 'You can enable notifications anytime in device Settings.',
        });
      }
    } catch (err) {
      console.warn('Error requesting notification permissions:', err);
      setEnableReminders(false);
    }
  };

  const handleToggleSundayDigest = async (val: boolean) => {
    Haptics.selectionAsync();
    if (!val) {
      setEnableSundayDigest(false);
      return;
    }

    try {
      const granted = await requestNotificationPermissions();
      if (granted) {
        setEnableSundayDigest(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast.success('Sunday Digest enabled', {
          description: 'Weekly 7 PM overview to plan your safe skips.',
        });
      } else {
        setEnableSundayDigest(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        toast.info('Notification permission not granted', {
          description: 'You can enable notifications anytime in device Settings.',
        });
      }
    } catch (err) {
      console.warn('Error requesting notification permissions:', err);
      setEnableSundayDigest(false);
    }
  };

  const handleFinish = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await completeOnboarding({
        targetPct,
        loadSampleData: false,
        enableReminders,
        sundayDigestEnabled: enableSundayDigest,
      });
    } catch (e) {
      console.error('Error completing onboarding:', e);
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await completeOnboarding({
        targetPct,
        loadSampleData: false,
        enableReminders: false,
        sundayDigestEnabled: false,
      });
    } catch (e) {
      console.error('Error skipping onboarding:', e);
      setIsSubmitting(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return <StepWelcome width={width} />;
      case 1:
        return (
          <StepTarget
            targetPct={targetPct}
            onChangeTargetPct={setTargetPct}
          />
        );
      case 2:
        return <StepSkipBank targetPct={targetPct} width={width} />;
      case 3:
        return (
          <StepAlerts
            targetPct={targetPct}
            width={width}
            enableReminders={enableReminders}
            enableSundayDigest={enableSundayDigest}
            onToggleReminders={handleToggleReminders}
            onToggleSundayDigest={handleToggleSundayDigest}
          />
        );
      default:
        return null;
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      edges={['top', 'left', 'right']}
    >
      {/* Top Header Bar */}
      <View className="relative flex-row items-center justify-between px-6 pt-2 pb-2 min-h-[44px]">
        <View style={{ zIndex: 10 }}>
          <TouchableOpacity
            accessible={currentStep > 0}
            accessibilityRole="button"
            accessibilityLabel="Go to previous step"
            accessibilityHint="Navigates to the previous onboarding screen"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            disabled={currentStep === 0}
            onPress={() => goToStep(currentStep - 1)}
            style={{
              opacity: currentStep > 0 ? 1 : 0,
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : 'rgba(0, 0, 0, 0.05)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronLeftIcon size={18} color={colors.text} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        {/* Non-interactive Progress Indicator */}
        <View
          pointerEvents="none"
          accessible={true}
          accessibilityRole="progressbar"
          accessibilityLabel={`Step ${currentStep + 1} of ${TOTAL_ONBOARDING_STEPS}`}
          accessibilityValue={{
            min: 1,
            max: TOTAL_ONBOARDING_STEPS,
            now: currentStep + 1,
          }}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View className="flex-row items-center gap-2">
            {Array.from({ length: TOTAL_ONBOARDING_STEPS }).map((_, idx) => (
              <ProgressDot
                key={idx}
                isActive={currentStep === idx}
                activeColor={colors.statusSafe}
                inactiveColor={
                  isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.15)'
                }
                reducedMotion={reducedMotion}
              />
            ))}
          </View>
        </View>

        {/* Skip Tour Button */}
        <View style={{ zIndex: 10 }}>
          {currentStep < TOTAL_ONBOARDING_STEPS - 1 ? (
            <TouchableOpacity
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding tour"
              accessibilityHint="Skips tour and sets up an empty timetable"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              activeOpacity={0.7}
              onPress={handleSkip}
              style={{
                flexShrink: 0,
                paddingHorizontal: 12,
                paddingVertical: 6,
                minHeight: 32,
                borderRadius: 999,
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.07)'
                  : 'rgba(0, 0, 0, 0.045)',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Text
                numberOfLines={1}
                style={[
                  onboardingStyles.sfText,
                  onboardingStyles.bold,
                  { color: colors.textSecondary, fontFamily: fontFamilyNames.bold },
                ]}
                className="text-xs font-bold tracking-wide"
              >
                Skip Tour
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 64 }} />
          )}
        </View>
      </View>

      {/* Linear Step Content */}
      <Animated.View
        key={currentStep}
        entering={reducedMotion ? undefined : FadeIn.duration(180)}
        style={{ flex: 1 }}
      >
        {renderStep()}
      </Animated.View>

      {/* Bottom Sticky Action Bar */}
      <View
        style={{
          paddingBottom: Math.max(insets.bottom, 16),
          borderTopWidth: 1,
          borderTopColor: colors.cardBorder,
          backgroundColor: colors.canvas,
        }}
        className="px-6 pt-3"
      >
        <TouchableOpacity
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={
            currentStep < TOTAL_ONBOARDING_STEPS - 1
              ? 'Continue to next step'
              : isSubmitting
              ? 'Setting up Bound'
              : 'Get started with Bound'
          }
          accessibilityHint={
            currentStep < TOTAL_ONBOARDING_STEPS - 1
              ? 'Navigates to the next onboarding step'
              : 'Completes onboarding and opens Bound'
          }
          accessibilityState={{ disabled: isSubmitting }}
          activeOpacity={0.85}
          onPress={() => {
            if (currentStep < TOTAL_ONBOARDING_STEPS - 1) {
              goToStep(currentStep + 1);
            } else {
              handleFinish();
            }
          }}
          disabled={isSubmitting}
          style={[
            onboardingStyles.ctaShadow,
            {
              backgroundColor: colors.primaryButton,
              borderRadius: 999,
            },
          ]}
          className="py-3.5 items-center justify-center flex-row gap-2"
        >
          <Text
            style={[
              onboardingStyles.sfText,
              onboardingStyles.extraBold,
              {
                color: colors.primaryButtonText,
                fontFamily: fontFamilyNames.extraBold,
              },
            ]}
            className="text-base font-extrabold tracking-wide"
          >
            {currentStep < TOTAL_ONBOARDING_STEPS - 1
              ? 'Continue'
              : isSubmitting
              ? 'Setting up Bound...'
              : 'Get Started'}
          </Text>
          {currentStep < TOTAL_ONBOARDING_STEPS - 1 && (
            <ChevronRightIcon
              size={18}
              color={colors.primaryButtonText}
              strokeWidth={2.6}
            />
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
