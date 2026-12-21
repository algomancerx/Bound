import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';
import { toast } from 'sonner-native';
import { BoundLogo } from '../src/components/BoundLogo';
import { CheckIcon, CloseIcon } from '../src/components/icons';
import {
  PAYWALL_ACCENT_DARK,
  PAYWALL_ACCENT_LIGHT,
  PAYWALL_ON_BRIGHT_GREEN,
  SOLID_GREEN_FILL,
  SPRING_PRESS,
  UnlockCheckmarkIcon,
  UnlockCtaHalo,
  UnlockParticleBurst,
  UnlockRingPulse,
} from '../src/components/paywall/AmbientGlow';
import { OpenBenefits } from '../src/components/paywall/OpenBenefits';
import { OpenTimeline } from '../src/components/paywall/OpenTimeline';
import { PlanSelector } from '../src/components/paywall/PlanSelector';
import { TrajectoryHero } from '../src/components/paywall/TrajectoryHero';
import {
  PLANS,
  buildPersonalizedPaywallContext,
  getRenewalDate,
  getTrialDates,
  type PlanId,
} from '../src/domain/paywall';
import { useAttendanceStore } from '../src/store/useAttendanceStore';
import { Haptics } from '../src/utils/haptics';
import { openLegalDocument } from '../src/utils/legal';
import {
  cancelTrialRenewalReminder,
  isTrialRenewalReminderScheduled,
  scheduleTrialRenewalReminder,
} from '../src/utils/notifications';
import { useTheme } from '../src/utils/theme';
import { fontFamilyNames } from '../src/utils/typography';

export default function PaywallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ source?: string }>();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;

  const isPro = useAttendanceStore((state) => state.isPro);
  const setPro = useAttendanceStore((state) => state.setPro);
  const refreshFromDb = useAttendanceStore((state) => state.refreshFromDb);
  const subjects = useAttendanceStore((state) => state.subjects);
  const sessions = useAttendanceStore((state) => state.sessions);
  const holidays = useAttendanceStore((state) => state.holidays);
  const globalTargetPct = useAttendanceStore((state) => state.settings.globalTargetPct);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('yearly');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ctaScale = useSharedValue(1);
  const ctaAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.get() }],
  }));

  useEffect(() => {
    let mounted = true;
    isTrialRenewalReminderScheduled().then((scheduled) => {
      if (mounted) setReminderEnabled(scheduled);
    });
    return () => {
      mounted = false;
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isUnlocking) return true;
      return false;
    });
    return () => sub.remove();
  }, [isUnlocking]);

  const holidayDates = useMemo(() => holidays.map((h) => h.date), [holidays]);

  const paywallContext = useMemo(
    () =>
      buildPersonalizedPaywallContext({
        subjects,
        sessions,
        holidays: holidayDates,
        globalTargetPct,
        source: params.source,
        isPro,
        isUnlocking,
      }),
    [subjects, sessions, holidayDates, globalTargetPct, params.source, isPro, isUnlocking]
  );

  const trialSchedule = useMemo(() => getTrialDates(new Date(), 7, 2), []);
  const semesterRenewal = useMemo(() => getRenewalDate(new Date(), 6), []);

  const activePlan = PLANS[selectedPlan];
  const isYearly = selectedPlan === 'yearly';
  const isPlannerSource = params.source === 'planner';
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const textAccentColor = isDark ? PAYWALL_ACCENT_DARK : PAYWALL_ACCENT_LIGHT;
  const ctaBg = isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL;
  const ctaFg = isDark ? PAYWALL_ON_BRIGHT_GREEN : '#FFFFFF';
  const showOutlinedProState = isPro && !isUnlocking;

  const handleSelectPlan = (planId: PlanId) => {
    if (planId === selectedPlan || isUnlocking) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedPlan(planId);
  };

  const handleToggleReminder = async (nextValue: boolean) => {
    if (reminderBusy) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    setReminderBusy(true);
    try {
      if (nextValue) {
        const scheduled = await scheduleTrialRenewalReminder(
          trialSchedule.reminderDate,
          trialSchedule.chargeDateShort,
          `${PLANS.yearly.price}${PLANS.yearly.periodSuffix}`
        );
        if (scheduled) {
          setReminderEnabled(true);
          toast.success(`Reminder set for ${trialSchedule.reminderShort}`);
        } else {
          setReminderEnabled(false);
          toast.info('Notifications are turned off', {
            description: 'Enable notifications in system settings to get a renewal alert.',
          });
        }
      } else {
        await cancelTrialRenewalReminder();
        setReminderEnabled(false);
        toast.info('Renewal reminder turned off');
      }
    } finally {
      setReminderBusy(false);
    }
  };

  const handlePrimaryPress = () => {
    if (isUnlocking) return;

    if (isPro && !__DEV__) {
      router.back();
      return;
    }

    const targetState = !isPro;

    try {
      Haptics.notificationAsync(
        targetState
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
    } catch {}

    setPro(targetState);

    if (targetState) {
      if (!isYearly) {
        cancelTrialRenewalReminder();
        setReminderEnabled(false);
      }

      setIsUnlocking(true);
      if (!shouldReduceMotion) {
        ctaScale.set(
          withSequence(
            withSpring(0.97, { duration: 110, dampingRatio: 1 }),
            withSpring(1, SPRING_PRESS)
          )
        );
      }
      const holdMs = shouldReduceMotion ? 550 : 1100;
      dismissTimerRef.current = setTimeout(() => {
        toast.success('Bound Pro Activated!', {
          description: isPlannerSource
            ? 'Attendance planner is now unlocked for all subjects.'
            : 'Your home screen widgets are now unlocked.',
        });
        router.back();
      }, holdMs);
    } else {
      cancelTrialRenewalReminder();
      setReminderEnabled(false);
      toast.info('Bound Pro Deactivated', {
        description: isPlannerSource
          ? 'Attendance planner is back in free preview mode.'
          : 'Widget is now in locked preview mode.',
      });
    }
  };

  const handleRestore = () => {
    if (isRestoring || isUnlocking) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    setIsRestoring(true);
    restoreTimerRef.current = setTimeout(() => {
      refreshFromDb();
      setIsRestoring(false);
      if (useAttendanceStore.getState().isPro) {
        toast.success('Bound Pro is active');
      } else {
        toast.info('No previous purchase found', {
          description: `${storeName} purchases will restore here once billing is live.`,
        });
      }
    }, 350);
  };

  const handleOpenPolicy = (title: 'Terms of Service' | 'Privacy Policy') => {
    try {
      Haptics.selectionAsync();
    } catch {}
    openLegalDocument(title === 'Privacy Policy' ? 'privacy' : 'terms');
  };

  const ctaLabel = isUnlocking
    ? 'Unlocked · Bound Pro'
    : showOutlinedProState
    ? __DEV__
      ? 'Pro Active · Tap to Revert Test'
      : 'Bound Pro Active · Done'
    : activePlan.ctaLabel;

  const billingNotice = showOutlinedProState
    ? __DEV__
      ? 'Device test mode · Tap above to preview locked state'
      : 'Bound Pro is active on this device.'
    : `Auto-renews unless cancelled in ${storeName}.`;

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      {/* Seamless atmospheric emerald wash fading into canvas — zero boxed header */}
      <View pointerEvents="none" style={styles.topAtmosphere}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="paywallTopWash" x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor={isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL}
                stopOpacity={isDark ? 0.16 : 0.10}
              />
              <Stop
                offset="65%"
                stopColor={isDark ? PAYWALL_ACCENT_DARK : SOLID_GREEN_FILL}
                stopOpacity={isDark ? 0.04 : 0.02}
              />
              <Stop offset="100%" stopColor={colors.canvas} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#paywallTopWash)" />
        </Svg>
      </View>

      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Whisper-quiet floating header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.logoAnchor}>
              <UnlockRingPulse
                trigger={isUnlocking}
                color={textAccentColor}
                reducedMotion={shouldReduceMotion}
              />
              <BoundLogo size={24} />
            </View>
            <Text style={[styles.brandName, { color: colors.text }]}>Bound</Text>
            <Text style={[styles.proWordmark, { color: textAccentColor }]}>PRO</Text>
          </View>

          <TouchableOpacity
            onPress={() => router.back()}
            disabled={isUnlocking}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={[
              styles.closeButton,
              {
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'rgba(17, 17, 20, 0.06)',
              },
            ]}
          >
            <CloseIcon size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Single seamless vertical canvas — ONLY the 2 plan cards are bordered */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 10) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Upper story: Hero + Free vs Pro + Timeline */}
          <View style={styles.storySection}>
            <Animated.View
              key={isUnlocking ? 'unlocking' : isPro ? 'pro' : 'locked'}
              entering={shouldReduceMotion ? undefined : FadeIn.duration(220)}
            >
              <TrajectoryHero
                headline={paywallContext.headline}
                subtitle={paywallContext.subtitle}
                focusSubject={paywallContext.focusSubject}
                targetPct={paywallContext.targetPct}
                isDark={isDark}
                textAccentColor={textAccentColor}
                reducedMotion={shouldReduceMotion}
              />
            </Animated.View>

            <OpenBenefits
              activeSubjectCount={paywallContext.activeSubjectCount}
              isDark={isDark}
              textAccentColor={textAccentColor}
            />

            <OpenTimeline
              selectedPlan={selectedPlan}
              trialSchedule={trialSchedule}
              semesterRenewal={semesterRenewal}
              reminderEnabled={reminderEnabled}
              reminderBusy={reminderBusy}
              onToggleReminder={handleToggleReminder}
              isDark={isDark}
              textAccentColor={textAccentColor}
            />
          </View>

          {/* Lower decision zone: The only 2 bordered cards + receipt + CTA */}
          <View style={styles.decisionSection}>
            <PlanSelector
              selectedPlan={selectedPlan}
              onSelectPlan={handleSelectPlan}
              isDark={isDark}
              textAccentColor={textAccentColor}
              reducedMotion={shouldReduceMotion}
            />

            {!showOutlinedProState && !isUnlocking && (
              <View style={styles.receiptRow}>
                {isYearly ? (
                  <>
                    <CheckIcon size={14} color={textAccentColor} strokeWidth={2.8} />
                    <Text style={[styles.receiptText, { color: colors.text }]}>
                      No payment due now
                    </Text>
                  </>
                ) : (
                  <Text style={[styles.receiptText, styles.tabular, { color: colors.textSecondary }]}>
                    {PLANS.semester.price} due today · cancel anytime
                  </Text>
                )}
              </View>
            )}

            <View style={styles.ctaStage}>
              <UnlockCtaHalo
                trigger={isUnlocking}
                color={textAccentColor}
                reducedMotion={shouldReduceMotion}
              />
              <Animated.View style={ctaAnimStyle}>
                <TouchableOpacity
                  activeOpacity={0.9}
                  delayPressIn={0}
                  disabled={isUnlocking}
                  onPressIn={() => {
                    if (!shouldReduceMotion && !isUnlocking) {
                      ctaScale.set(withSpring(0.98, SPRING_PRESS));
                    }
                  }}
                  onPressOut={() => {
                    if (!shouldReduceMotion && !isUnlocking) {
                      ctaScale.set(withSpring(1, SPRING_PRESS));
                    }
                  }}
                  onPress={handlePrimaryPress}
                  accessibilityRole="button"
                  accessibilityLabel={ctaLabel}
                  style={[
                    styles.ctaButton,
                    showOutlinedProState
                      ? {
                          backgroundColor: colors.card,
                          borderWidth: 1.5,
                          borderColor: textAccentColor,
                        }
                      : {
                          backgroundColor: ctaBg,
                        },
                  ]}
                >
                  <View style={styles.ctaRow}>
                    {isUnlocking && (
                      <UnlockCheckmarkIcon
                        active={isUnlocking}
                        color={ctaFg}
                        reducedMotion={shouldReduceMotion}
                      />
                    )}
                    <Text
                      style={[
                        styles.ctaText,
                        styles.tabular,
                        { color: showOutlinedProState ? textAccentColor : ctaFg },
                      ]}
                    >
                      {ctaLabel}
                    </Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
              <UnlockParticleBurst
                trigger={isUnlocking}
                reducedMotion={shouldReduceMotion}
              />
            </View>

            <Text style={[styles.billingNotice, { color: colors.textMuted }]}>
              {billingNotice}
            </Text>

            <View style={styles.utilityRow}>
              <TouchableOpacity
                onPress={handleRestore}
                disabled={isRestoring || isUnlocking}
                accessibilityRole="button"
                accessibilityLabel="Restore Purchases"
                accessibilityState={{ busy: isRestoring }}
                style={styles.utilityTapTarget}
              >
                <Text style={[styles.utilityText, { color: colors.textSecondary }]}>
                  {isRestoring ? 'Checking...' : 'Restore'}
                </Text>
              </TouchableOpacity>

              <Text
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={[styles.utilityDot, { color: colors.textDim }]}
              >
                ·
              </Text>

              <TouchableOpacity
                onPress={() => handleOpenPolicy('Terms of Service')}
                accessibilityRole="button"
                accessibilityLabel="Terms of Service"
                style={styles.utilityTapTarget}
              >
                <Text style={[styles.utilityText, { color: colors.textSecondary }]}>
                  Terms
                </Text>
              </TouchableOpacity>

              <Text
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={[styles.utilityDot, { color: colors.textDim }]}
              >
                ·
              </Text>

              <TouchableOpacity
                onPress={() => handleOpenPolicy('Privacy Policy')}
                accessibilityRole="button"
                accessibilityLabel="Privacy Policy"
                style={styles.utilityTapTarget}
              >
                <Text style={[styles.utilityText, { color: colors.textSecondary }]}>
                  Privacy
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  topAtmosphere: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },
  safeArea: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logoAnchor: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  proWordmark: {
    fontFamily: fontFamilyNames.extraBold,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginTop: 1,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 4,
    gap: 16,
  },
  storySection: {
    gap: 18,
  },
  decisionSection: {
    paddingTop: 2,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 11,
    marginBottom: 8,
  },
  receiptText: {
    fontFamily: fontFamilyNames.semiBold,
    fontSize: 12.5,
    fontWeight: '600',
  },
  ctaStage: {
    position: 'relative',
    overflow: 'visible',
  },
  ctaButton: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  billingNotice: {
    fontFamily: fontFamilyNames.regular,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 7,
    lineHeight: 15,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityTapTarget: {
    minHeight: 48,
    minWidth: 52,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityText: {
    fontFamily: fontFamilyNames.medium,
    fontSize: 11.5,
  },
  utilityDot: {
    fontSize: 11.5,
  },
});
