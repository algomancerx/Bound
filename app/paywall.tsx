import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { toast } from 'sonner-native';
import { Haptics } from '../src/utils/haptics';
import { useAttendanceStore } from '../src/store/useAttendanceStore';
import { useTheme } from '../src/utils/theme';
import { openLegalDocument } from '../src/utils/legal';
import { BoundLogo } from '../src/components/BoundLogo';
import {
  CalendarSparklesIcon,
  CheckIcon,
  CloseIcon,
} from '../src/components/icons';
import { fontFamilyNames } from '../src/utils/typography';

type PlanId = 'semester' | 'yearly';

interface SubscriptionPlan {
  id: PlanId;
  name: string;
  price: string;
  originalPrice?: string;
  periodSuffix: string;
  duration: string;
  monthlyEquivalent: string;
  badge?: string;
  trialNote?: string;
  ctaLabel: string;
}

const PLANS: Record<PlanId, SubscriptionPlan> = {
  semester: {
    id: 'semester',
    name: 'Semester',
    price: '₹99',
    periodSuffix: '/6 mo',
    duration: '6 months',
    monthlyEquivalent: '~₹17/mo',
    ctaLabel: 'Continue · ₹99 / 6 months',
  },
  yearly: {
    id: 'yearly',
    name: 'Yearly',
    price: '₹149',
    originalPrice: '₹198',
    periodSuffix: '/yr',
    duration: '12 months',
    monthlyEquivalent: '~₹12/mo',
    badge: 'Save 25%',
    trialNote: '7 days free',
    ctaLabel: 'Start 7-day free trial',
  },
};

// High-contrast emerald fill (>= 4.75:1 WCAG AA with #FFFFFF text) matching Save 25% badge & primary CTA
const SOLID_GREEN_FILL = '#0A8535';
const SPRING_PRESS = { duration: 280, dampingRatio: 1 };
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function getContrastTextColor(hex: string, fallbackDark: string): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return fallbackDark;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#06210F' : '#FFFFFF';
}

function calcPreviewStats(present: number, absent: number, targetPct: number) {
  const total = present + absent;
  const pct = total > 0 ? Math.round((present / total) * 100) : 0;
  const pctExact = total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0;
  const safe = pctExact >= targetPct;
  const t = targetPct / 100;
  const safeSkips =
    t > 0 ? Math.max(0, Math.floor(present / t - total)) : 0;
  const classesToRecover =
    t < 1 ? Math.max(0, Math.ceil((t * total - present) / (1 - t))) : 0;
  return { pct, pctExact, safe, safeSkips, classesToRecover };
}

const BURST_PARTICLES = [
  { dx: -132, dy: -46, size: 7, color: '#3DDC84', pill: false, delay: 0 },
  { dx: -108, dy: -88, size: 8, color: '#FFB020', pill: true, delay: 18 },
  { dx: -76, dy: -116, size: 6, color: '#1E9BFF', pill: false, delay: 8 },
  { dx: -42, dy: -130, size: 8, color: '#3DDC84', pill: true, delay: 24 },
  { dx: -12, dy: -104, size: 6, color: '#FFFFFF', pill: false, delay: 12 },
  { dx: 18, dy: -128, size: 7, color: '#FFB020', pill: false, delay: 20 },
  { dx: 52, dy: -114, size: 8, color: '#3DDC84', pill: true, delay: 6 },
  { dx: 88, dy: -92, size: 6, color: '#1E9BFF', pill: false, delay: 26 },
  { dx: 122, dy: -60, size: 8, color: '#FFB020', pill: true, delay: 14 },
  { dx: 138, dy: -22, size: 6, color: '#3DDC84', pill: false, delay: 4 },
  { dx: -140, dy: -14, size: 6, color: '#1E9BFF', pill: false, delay: 16 },
  { dx: 96, dy: -32, size: 5, color: '#FFFFFF', pill: false, delay: 28 },
] as const;

interface GlowOrbProps {
  id: string;
  color: string;
  maxOpacity: number;
  size: number;
  basePosition: { top?: number; bottom?: number; left?: number; right?: number };
  driftX: number;
  driftY: number;
  durationMs: number;
  reducedMotion: boolean;
}

const GlowOrb: React.FC<GlowOrbProps> = ({
  id,
  color,
  maxOpacity,
  size,
  basePosition,
  driftX,
  driftY,
  durationMs,
  reducedMotion,
}) => {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(tx);
      cancelAnimation(ty);
      cancelAnimation(scale);
      tx.set(0);
      ty.set(0);
      scale.set(1);
      return;
    }

    const easing = Easing.inOut(Easing.sin);
    tx.set(
      withRepeat(
        withSequence(
          withTiming(driftX, { duration: durationMs, easing }),
          withTiming(0, { duration: durationMs, easing })
        ),
        -1,
        false
      )
    );
    ty.set(
      withRepeat(
        withSequence(
          withTiming(driftY, { duration: durationMs * 1.15, easing }),
          withTiming(0, { duration: durationMs * 1.15, easing })
        ),
        -1,
        false
      )
    );
    scale.set(
      withRepeat(
        withSequence(
          withTiming(1.12, { duration: durationMs * 0.9, easing }),
          withTiming(0.95, { duration: durationMs * 0.9, easing })
        ),
        -1,
        false
      )
    );

    return () => {
      cancelAnimation(tx);
      cancelAnimation(ty);
      cancelAnimation(scale);
    };
  }, [reducedMotion, driftX, driftY, durationMs]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.get() },
      { translateY: ty.get() },
      { scale: scale.get() },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          ...basePosition,
        },
        animStyle,
      ]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={color} stopOpacity={maxOpacity} />
            <Stop offset="48%" stopColor={color} stopOpacity={maxOpacity * 0.38} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
};

interface AmbientThemeGradientProps {
  isDark: boolean;
  isUnlocking: boolean;
  reducedMotion: boolean;
}

const AmbientThemeGradient: React.FC<AmbientThemeGradientProps> = ({
  isDark,
  isUnlocking,
  reducedMotion,
}) => {
  const flareScale = useSharedValue(1);
  const washOpacity = useSharedValue(0);

  useEffect(() => {
    if (!isUnlocking) {
      flareScale.set(1);
      washOpacity.set(0);
      return;
    }

    if (!reducedMotion) {
      washOpacity.set(
        withSequence(
          withTiming(isDark ? 0.28 : 0.22, { duration: 220, easing: EASE_OUT }),
          withTiming(0, { duration: 760, easing: EASE_OUT })
        )
      );
      flareScale.set(
        withSequence(
          withTiming(1.28, { duration: 320, easing: EASE_OUT }),
          withTiming(1.03, { duration: 720, easing: EASE_OUT })
        )
      );
    }
  }, [isUnlocking, isDark, reducedMotion]);

  const flareStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flareScale.get() }],
  }));

  const washStyle = useAnimatedStyle(() => ({
    opacity: washOpacity.get(),
  }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, flareStyle]}>
        {/* Low-opacity ambient theme glow in dark mode so foreground text contrast remains crisp */}
        <GlowOrb
          id="paywallOrbEmerald"
          color={isDark ? '#3DDC84' : '#0D8A33'}
          maxOpacity={isDark ? 0.20 : 0.18}
          size={260}
          basePosition={{ top: -95, left: -75 }}
          driftX={34}
          driftY={20}
          durationMs={4800}
          reducedMotion={reducedMotion}
        />
        <GlowOrb
          id="paywallOrbAmber"
          color="#FFB020"
          maxOpacity={isDark ? 0.13 : 0.18}
          size={230}
          basePosition={{ bottom: -95, right: -65 }}
          driftX={-30}
          driftY={-18}
          durationMs={5600}
          reducedMotion={reducedMotion}
        />
        <GlowOrb
          id="paywallOrbBlue"
          color="#1E9BFF"
          maxOpacity={isDark ? 0.12 : 0.14}
          size={200}
          basePosition={{ top: -30, right: -45 }}
          driftX={-22}
          driftY={24}
          durationMs={6400}
          reducedMotion={reducedMotion}
        />
      </Animated.View>

      {/* Additive emerald shimmer wash on unlock */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDark ? '#3DDC84' : '#0A8535' },
          washStyle,
        ]}
      />
    </View>
  );
};

interface UnlockCheckmarkIconProps {
  active: boolean;
  color: string;
  reducedMotion: boolean;
}

const UnlockCheckmarkIcon: React.FC<UnlockCheckmarkIconProps> = ({
  active,
  color,
  reducedMotion,
}) => {
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      scale.set(0.8);
      opacity.set(0);
      return;
    }
    opacity.set(reducedMotion ? 1 : withTiming(1, { duration: 180, easing: EASE_OUT }));
    scale.set(
      reducedMotion ? 1 : withSpring(1, { duration: 280, dampingRatio: 0.85 })
    );
  }, [active, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={style}>
      <CheckIcon size={17} color={color} strokeWidth={2.6} />
    </Animated.View>
  );
};

interface ParticleMarkProps {
  spec: (typeof BURST_PARTICLES)[number];
  trigger: boolean;
  reducedMotion: boolean;
}

const ParticleMark: React.FC<ParticleMarkProps> = ({
  spec,
  trigger,
  reducedMotion,
}) => {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reducedMotion) {
      cancelAnimation(progress);
      progress.set(0);
      return;
    }
    progress.set(0);
    progress.set(
      withDelay(
        spec.delay,
        withTiming(1, { duration: 680, easing: EASE_OUT })
      )
    );
    return () => cancelAnimation(progress);
  }, [trigger, reducedMotion, spec.delay]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (p <= 0 || p >= 1) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.7 }] };
    }
    const opacity = p < 0.16 ? p / 0.16 : 1 - (p - 0.16) / 0.84;
    const scale = 0.75 + 0.45 * Math.sin(p * Math.PI);
    const tx = spec.dx * p;
    const ty = spec.dy * p + 22 * p * p;
    return {
      opacity,
      transform: [{ translateX: tx }, { translateY: ty }, { scale }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: spec.pill ? spec.size * 1.6 : spec.size,
          height: spec.size * (spec.pill ? 0.85 : 1),
          borderRadius: 999,
          backgroundColor: spec.color,
        },
        animStyle,
      ]}
    />
  );
};

const UnlockParticleBurst: React.FC<{
  trigger: boolean;
  reducedMotion: boolean;
}> = ({ trigger, reducedMotion }) => {
  if (reducedMotion) return null;
  return (
    <View pointerEvents="none" style={styles.burstOrigin}>
      {BURST_PARTICLES.map((spec, index) => (
        <ParticleMark
          key={index}
          spec={spec}
          trigger={trigger}
          reducedMotion={reducedMotion}
        />
      ))}
    </View>
  );
};

const UnlockCtaHalo: React.FC<{
  trigger: boolean;
  color: string;
  reducedMotion: boolean;
}> = ({ trigger, color, reducedMotion }) => {
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reducedMotion) {
      opacity.set(0);
      scaleX.set(1);
      scaleY.set(1);
      return;
    }
    opacity.set(
      withSequence(
        withTiming(0.75, { duration: 100, easing: EASE_OUT }),
        withTiming(0, { duration: 480, easing: EASE_OUT })
      )
    );
    scaleX.set(withTiming(1.06, { duration: 520, easing: EASE_OUT }));
    scaleY.set(withTiming(1.36, { duration: 520, easing: EASE_OUT }));
  }, [trigger, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scaleX: scaleX.get() }, { scaleY: scaleY.get() }],
  }));

  if (reducedMotion) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: 26,
          borderWidth: 2,
          borderColor: color,
        },
        style,
      ]}
    />
  );
};

interface UnlockRingPulseProps {
  trigger: boolean;
  color: string;
  reducedMotion: boolean;
}

const UnlockRingPulse: React.FC<UnlockRingPulseProps> = ({
  trigger,
  color,
  reducedMotion,
}) => {
  const scale = useSharedValue(0.95);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reducedMotion) {
      scale.set(0.95);
      opacity.set(0);
      return;
    }

    opacity.set(
      withSequence(
        withTiming(0.7, { duration: 110, easing: EASE_OUT }),
        withTiming(0, { duration: 560, easing: EASE_OUT })
      )
    );
    scale.set(0.95);
    scale.set(withTiming(1.7, { duration: 640, easing: EASE_OUT }));
  }, [trigger, reducedMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  if (reducedMotion) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: 2,
          borderColor: color,
        },
        ringStyle,
      ]}
    />
  );
};

interface PaywallHeroCarouselProps {
  initialSlide: number;
  isDark: boolean;
  isUnlocking: boolean;
  textAccentColor: string;
  reducedMotion: boolean;
}

const PaywallHeroCarousel: React.FC<PaywallHeroCarouselProps> = ({
  initialSlide,
  isDark,
  isUnlocking,
  textAccentColor,
  reducedMotion,
}) => {
  const { colors } = useTheme();
  const subjects = useAttendanceStore((s) => s.subjects);
  const sessions = useAttendanceStore((s) => s.sessions);
  const globalTargetPct = useAttendanceStore((s) => s.settings.globalTargetPct);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const hasScrolledInitial = useRef(false);
  const [cardWidth, setCardWidth] = useState(0);
  const [activeSlide, setActiveSlide] = useState(initialSlide);

  // Interactive Slide 1 state: 1-tap attendance on home screen widget preview
  const [csMark, setCsMark] = useState<'present' | 'absent' | null>(null);
  const [maMark, setMaMark] = useState<'present' | 'absent' | null>(null);
  const [focusedMiniIdx, setFocusedMiniIdx] = useState<0 | 1>(1);

  // Interactive Slide 2 state: tappable 3-day leave simulation (defaults to showing cutoff breach)
  const [simSubjectIdx, setSimSubjectIdx] = useState<0 | 1>(0);
  const [skippedDays, setSkippedDays] = useState<Record<string, boolean>>({
    Wed: true,
    Thu: true,
    Fri: false,
  });

  const surfaceBg = isDark ? 'rgba(27, 28, 33, 0.86)' : 'rgba(251, 251, 253, 0.88)';
  const rowChipBg = isDark ? 'rgba(38, 40, 48, 0.85)' : 'rgba(241, 242, 246, 0.94)';
  const rowDivider = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';
  const warnColor = isDark ? '#FFB020' : '#92400E';

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archivedAt),
    [subjects]
  );

  // Build up to 2 live subjects from user data, falling back to CS201 / MA204
  const previewSubjects = useMemo(() => {
    const computed = activeSubjects.slice(0, 2).map((sub, idx) => {
      let present = sub.baselinePresent;
      let absent = sub.baselineAbsent;
      for (const sess of sessions) {
        if (sess.subjectId === sub.id) {
          if (sess.status === 'present') present += 1;
          else if (sess.status === 'absent') absent += 1;
        }
      }
      const total = present + absent;
      const fallbackPresent = idx === 0 ? 17 : 17;
      const fallbackAbsent = idx === 0 ? 4 : 6;
      const resolvedPresent = total > 0 ? present : fallbackPresent;
      const resolvedAbsent = total > 0 ? absent : fallbackAbsent;
      const target = sub.targetPct ?? globalTargetPct ?? 75;
      const baseStats = calcPreviewStats(resolvedPresent, resolvedAbsent, target);
      const code = (sub.code || sub.name.slice(0, 5)).toUpperCase();
      const tag = code.slice(0, 2);
      return {
        key: sub.id,
        tag,
        code,
        name: sub.name,
        present: resolvedPresent,
        absent: resolvedAbsent,
        basePct: baseStats.pct,
        basePctExact: baseStats.pctExact,
        target,
        color: sub.color || (idx === 0 ? textAccentColor : warnColor),
      };
    });

    const first = computed[0] ?? {
      key: 'cs',
      tag: 'CS',
      code: 'CS201',
      name: 'Operating Systems',
      present: 17,
      absent: 4,
      basePct: 81,
      basePctExact: 81.0,
      target: 75,
      color: textAccentColor,
    };
    const second = computed[1] ?? {
      key: 'ma',
      tag: 'MA',
      code: 'MA204',
      name: 'Linear Algebra',
      present: 17,
      absent: 6,
      basePct: 74,
      basePctExact: 73.9,
      target: 75,
      color: warnColor,
    };
    return [first, second] as const;
  }, [activeSubjects, globalTargetPct, sessions, textAccentColor, warnColor]);

  const firstSubj = previewSubjects[0];
  const secondSubj = previewSubjects[1];

  const firstStats = calcPreviewStats(
    firstSubj.present + (csMark === 'present' ? 1 : 0),
    firstSubj.absent + (csMark === 'absent' ? 1 : 0),
    firstSubj.target
  );
  const firstPct = firstStats.pct;
  const firstSubText = firstStats.safe
    ? `09:00 · Safe (+${firstStats.safeSkips} ${firstStats.safeSkips === 1 ? 'skip' : 'skips'})`
    : `09:00 · Need ${firstStats.classesToRecover} ${firstStats.classesToRecover === 1 ? 'class' : 'classes'}`;

  const secondStats = calcPreviewStats(
    secondSubj.present + (maMark === 'present' ? 1 : 0),
    secondSubj.absent + (maMark === 'absent' ? 1 : 0),
    secondSubj.target
  );
  const secondPct = secondStats.pct;
  const secondSubText = secondStats.safe
    ? `11:00 · Safe (+${secondStats.safeSkips} ${secondStats.safeSkips === 1 ? 'skip' : 'skips'})`
    : `11:00 · Need ${secondStats.classesToRecover} ${secondStats.classesToRecover === 1 ? 'class' : 'classes'}`;

  const miniSubj = focusedMiniIdx === 0 ? firstSubj : secondSubj;
  const miniPct = focusedMiniIdx === 0 ? firstPct : secondPct;
  const miniStats = focusedMiniIdx === 0 ? firstStats : secondStats;

  const miniBarWidth = useSharedValue(Math.min(100, Math.max(8, miniPct)));
  useEffect(() => {
    const targetMiniW = Math.min(100, Math.max(8, miniPct));
    if (reducedMotion) {
      miniBarWidth.set(targetMiniW);
    } else {
      miniBarWidth.set(withTiming(targetMiniW, { duration: 220, easing: EASE_OUT }));
    }
  }, [miniBarWidth, miniPct, reducedMotion]);

  const animatedMiniBarStyle = useAnimatedStyle(() => ({
    width: `${miniBarWidth.get()}%`,
  }));

  const widgetRows = [
    {
      key: firstSubj.key,
      tag: firstSubj.tag,
      title: `${firstSubj.code} · ${firstPct}%`,
      sub: firstSubText,
      badgeBg: firstSubj.color,
      mark: csMark,
      onToggle: (next: 'present' | 'absent') => {
        try {
          Haptics.selectionAsync();
        } catch {}
        setFocusedMiniIdx(0);
        setCsMark((prev) => (prev === next ? null : next));
      },
    },
    {
      key: secondSubj.key,
      tag: secondSubj.tag,
      title: `${secondSubj.code} · ${secondPct}%`,
      sub: secondSubText,
      badgeBg: secondSubj.color,
      mark: maMark,
      onToggle: (next: 'present' | 'absent') => {
        try {
          Haptics.selectionAsync();
        } catch {}
        setFocusedMiniIdx(1);
        setMaMark((prev) => (prev === next ? null : next));
      },
    },
  ];

  const skipCount = Object.values(skippedDays).filter(Boolean).length;
  const simSubj = simSubjectIdx === 0 ? firstSubj : secondSubj;
  const simBaseExact = simSubj.basePctExact;
  const simStats = calcPreviewStats(
    simSubj.present + (3 - skipCount),
    simSubj.absent + skipCount,
    simSubj.target
  );
  const simPct = simStats.pctExact;
  const simSafe = simStats.safe;
  const otherSimSubj = simSubjectIdx === 0 ? secondSubj : firstSubj;
  const otherSimStats = calcPreviewStats(
    otherSimSubj.present + (3 - skipCount),
    otherSimSubj.absent + skipCount,
    otherSimSubj.target
  );
  const isSimModified = !skippedDays.Wed || !skippedDays.Thu || skippedDays.Fri;
  const simSummary =
    skipCount === 0
      ? `All attended → ${simPct.toFixed(1)}% · Safe`
      : `Skip ${skipCount}d → ${simPct.toFixed(1)}% · ${simSafe ? 'Safe' : `Need ${simStats.classesToRecover}`}`;

  const cutoffWidth = useSharedValue(Math.min(100, Math.max(4, simPct)));
  useEffect(() => {
    const targetW = Math.min(100, Math.max(4, simPct));
    if (reducedMotion) {
      cutoffWidth.set(targetW);
    } else {
      cutoffWidth.set(withTiming(targetW, { duration: 240, easing: EASE_OUT }));
    }
  }, [cutoffWidth, reducedMotion, simPct]);

  const animatedCutoffStyle = useAnimatedStyle(() => ({
    width: `${cutoffWidth.get()}%`,
  }));

  useEffect(() => {
    if (cardWidth > 0 && !hasScrolledInitial.current) {
      hasScrolledInitial.current = true;
      if (initialSlide > 0) {
        scrollRef.current?.scrollTo({ x: initialSlide * cardWidth, animated: false });
      }
    }
  }, [cardWidth, initialSlide]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (cardWidth <= 0) return;
    const nextIndex = Math.round(e.nativeEvent.contentOffset.x / cardWidth);
    if (nextIndex !== activeSlide) {
      setActiveSlide(nextIndex);
    }
  };

  const goToSlide = (index: number) => {
    if (index === activeSlide || cardWidth <= 0) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    setActiveSlide(index);
    scrollRef.current?.scrollTo({
      x: index * cardWidth,
      animated: !reducedMotion,
    });
  };

  const otherSubjectCount = Math.max(0, activeSubjects.length - 1);

  return (
    <View>
      {/* 2-Tab Pill Switcher above hero preview */}
      <View accessibilityRole="tablist" style={styles.slideTabRow}>
        {[
          { idx: 0, label: '5×2 Widget' },
          { idx: 1, label: 'Leave Planner' },
        ].map(({ idx, label }) => {
          const isCurrent = activeSlide === idx;
          return (
            <TouchableOpacity
              key={idx}
              onPress={() => goToSlide(idx)}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isCurrent }}
              accessibilityLabel={`Preview ${label}`}
              style={[
                styles.slideTab,
                {
                  backgroundColor: isCurrent
                    ? isDark
                      ? 'rgba(61, 220, 132, 0.14)'
                      : 'rgba(10, 133, 53, 0.10)'
                    : 'transparent',
                  borderColor: isCurrent
                    ? isDark
                      ? 'rgba(61, 220, 132, 0.35)'
                      : 'rgba(10, 133, 53, 0.28)'
                    : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.sfText,
                  {
                    color: isCurrent ? textAccentColor : colors.textSecondary,
                    fontFamily: isCurrent ? fontFamilyNames.bold : fontFamilyNames.medium,
                    fontSize: 11.5,
                  },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}
        style={[
          styles.previewCard,
          {
            backgroundColor: surfaceBg,
            borderColor: rowDivider,
          },
        ]}
      >
        <AmbientThemeGradient
          isDark={isDark}
          isUnlocking={isUnlocking}
          reducedMotion={reducedMotion}
        />

        {cardWidth > 0 && (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            onMomentumScrollEnd={handleMomentumEnd}
            scrollEventThrottle={16}
            style={styles.carouselScroll}
          >
            {/* Slide 1: Interactive 5×2 & 2×2 Home Screen Widgets */}
            <View
              accessibilityElementsHidden={activeSlide !== 0}
              importantForAccessibility={activeSlide === 0 ? 'yes' : 'no-hide-descendants'}
              style={[styles.slidePane, { width: cardWidth, justifyContent: 'space-between' }]}
            >
              <View
                style={[
                  styles.widgetShell,
                  {
                    backgroundColor: isDark ? 'rgba(20, 22, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)',
                    borderColor: rowDivider,
                  },
                ]}
              >
                <View style={styles.previewHeader}>
                  <View style={styles.widgetHeaderLeft}>
                    <BoundLogo size={16} />
                    <Text
                      style={[
                        styles.sfText,
                        { color: colors.text, fontFamily: fontFamilyNames.bold, fontSize: 12.5 },
                      ]}
                    >
                      Home Screen · 5×2
                    </Text>
                  </View>
                  {csMark || maMark ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
                      onPress={() => {
                        try {
                          Haptics.selectionAsync();
                        } catch {}
                        setCsMark(null);
                        setMaMark(null);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Reset widget preview"
                      style={[styles.livePill, { backgroundColor: rowChipBg }]}
                    >
                      <Text
                        style={[
                          styles.sfText,
                          { color: textAccentColor, fontFamily: fontFamilyNames.semiBold, fontSize: 11.5 },
                        ]}
                      >
                        Synced · Reset
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text
                      style={[
                        styles.sfText,
                        { color: colors.textMuted, fontFamily: fontFamilyNames.medium, fontSize: 11.5 },
                      ]}
                    >
                      Tap ✓ / ✕ to test
                    </Text>
                  )}
                </View>

                <View style={styles.widgetList}>
                  {widgetRows.map((slot) => {
                    const isPresent = slot.mark === 'present';
                    const isAbsent = slot.mark === 'absent';
                    const rowActiveBorder = isPresent
                      ? isDark
                        ? 'rgba(61, 220, 132, 0.45)'
                        : 'rgba(10, 133, 53, 0.35)'
                      : isAbsent
                      ? isDark
                        ? 'rgba(255, 107, 107, 0.45)'
                        : 'rgba(220, 38, 38, 0.35)'
                      : 'transparent';
                    return (
                      <View
                        key={slot.key}
                        style={[
                          styles.widgetRow,
                          {
                            backgroundColor: rowChipBg,
                            borderWidth: 1,
                            borderColor: rowActiveBorder,
                          },
                        ]}
                      >
                        <View style={styles.widgetRowLeft}>
                          <View style={[styles.widgetTag, { backgroundColor: slot.badgeBg }]}>
                            <Text
                              style={[
                                styles.sfText,
                                {
                                  color: getContrastTextColor(slot.badgeBg, isDark ? '#06210F' : '#FFFFFF'),
                                  fontFamily: fontFamilyNames.bold,
                                  fontSize: 10.5,
                                },
                              ]}
                            >
                              {slot.tag}
                            </Text>
                          </View>
                          <View style={styles.widgetTextWrap}>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.sfText,
                                styles.tabular,
                                { color: colors.text, fontFamily: fontFamilyNames.bold, fontSize: 12.5 },
                              ]}
                            >
                              {slot.title}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.sfText,
                                { color: colors.textMuted, fontFamily: fontFamilyNames.medium, fontSize: 11 },
                              ]}
                            >
                              {slot.sub}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.widgetActions}>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => slot.onToggle('present')}
                            hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isPresent }}
                            accessibilityLabel={`Preview mark ${slot.tag} present`}
                            style={[
                              styles.widgetActionBtn,
                              {
                                backgroundColor: isPresent ? SOLID_GREEN_FILL : colors.card,
                              },
                            ]}
                          >
                            <CheckIcon
                              size={14}
                              color={isPresent ? '#FFFFFF' : colors.textMuted}
                              strokeWidth={2.5}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => slot.onToggle('absent')}
                            hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isAbsent }}
                            accessibilityLabel={`Preview mark ${slot.tag} absent`}
                            style={[
                              styles.widgetActionBtn,
                              {
                                backgroundColor: isAbsent
                                  ? isDark
                                    ? 'rgba(255, 107, 107, 0.28)'
                                    : 'rgba(220, 38, 38, 0.16)'
                                  : colors.card,
                              },
                            ]}
                          >
                            <CloseIcon
                              size={13}
                              color={isAbsent ? (isDark ? '#FF6B6B' : '#DC2626') : colors.textMuted}
                              strokeWidth={2.3}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Interactive 2×2 Subject Cutoff Widget Peek */}
              <TouchableOpacity
                activeOpacity={0.78}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                onPress={() => {
                  try {
                    Haptics.selectionAsync();
                  } catch {}
                  setFocusedMiniIdx((prev) => (prev === 0 ? 1 : 0));
                }}
                accessibilityRole="button"
                accessibilityLabel={`2 by 2 Cutoff Widget for ${miniSubj.code}, ${miniPct} percent. Tap to switch subject.`}
                style={[
                  styles.miniSubjectWidgetPill,
                  {
                    backgroundColor: isDark ? 'rgba(20, 22, 27, 0.88)' : 'rgba(255, 255, 255, 0.90)',
                    borderColor: rowDivider,
                  },
                ]}
              >
                <View style={styles.miniWidgetLeft}>
                  <View style={[styles.miniWidgetDot, { backgroundColor: miniSubj.color }]} />
                  <Text
                    style={[
                      styles.sfText,
                      { color: colors.textSecondary, fontFamily: fontFamilyNames.semiBold, fontSize: 11.5 },
                    ]}
                  >
                    2×2 · {miniSubj.code} ⇄
                  </Text>
                </View>
                <View style={styles.miniWidgetRight}>
                  <View style={[styles.miniBarTrack, { backgroundColor: rowChipBg }]}>
                    <Animated.View
                      style={[
                        styles.miniBarFill,
                        animatedMiniBarStyle,
                        {
                          backgroundColor: miniStats.safe ? textAccentColor : warnColor,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      {
                        color: miniStats.safe ? textAccentColor : warnColor,
                        fontFamily: fontFamilyNames.bold,
                        fontSize: 11.5,
                      },
                    ]}
                  >
                    {miniPct}% · {miniStats.safe ? `Safe (+${miniStats.safeSkips})` : `Need ${miniStats.classesToRecover}`}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Slide 2: Interactive Attendance Planner Preview */}
            <View
              accessibilityElementsHidden={activeSlide !== 1}
              importantForAccessibility={activeSlide === 1 ? 'yes' : 'no-hide-descendants'}
              style={[styles.slidePane, { width: cardWidth, gap: 8 }]}
            >
              <View
                style={[
                  styles.widgetShell,
                  {
                    backgroundColor: isDark ? 'rgba(20, 22, 27, 0.92)' : 'rgba(255, 255, 255, 0.94)',
                    borderColor: rowDivider,
                  },
                ]}
              >
                <View style={styles.previewHeader}>
                  <View style={styles.widgetHeaderLeft}>
                    <CalendarSparklesIcon size={13} color={textAccentColor} strokeWidth={2.2} />
                    <Text
                      style={[
                        styles.sfText,
                        { color: colors.textMuted, fontFamily: fontFamilyNames.medium, fontSize: 11.5 },
                      ]}
                    >
                      Tap days
                    </Text>
                    {isSimModified && (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        hitSlop={{ top: 14, bottom: 14, left: 6, right: 6 }}
                        onPress={() => {
                          try {
                            Haptics.selectionAsync();
                          } catch {}
                          setSkippedDays({ Wed: true, Thu: true, Fri: false });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Reset leave simulation"
                        style={[styles.livePill, { backgroundColor: rowChipBg }]}
                      >
                        <Text
                          style={[
                            styles.sfText,
                            { color: textAccentColor, fontFamily: fontFamilyNames.semiBold, fontSize: 11 },
                          ]}
                        >
                          Reset
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      {
                        color: simSafe ? textAccentColor : warnColor,
                        fontFamily: fontFamilyNames.bold,
                        fontSize: 12,
                      },
                    ]}
                  >
                    {simSummary}
                  </Text>
                </View>

                <View style={styles.dayStripRow}>
                  {(['Wed', 'Thu', 'Fri'] as const).map((day) => {
                    const isSkipped = skippedDays[day];
                    return (
                      <TouchableOpacity
                        key={day}
                        activeOpacity={0.78}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSkipped }}
                        accessibilityLabel={`${day}: ${isSkipped ? 'Skip' : 'Attend'}. Tap to toggle.`}
                        onPress={() => {
                          try {
                            Haptics.selectionAsync();
                          } catch {}
                          setSkippedDays((prev) => ({ ...prev, [day]: !prev[day] }));
                        }}
                        style={[
                          styles.dayStripCell,
                          {
                            backgroundColor: isSkipped
                              ? simSafe
                                ? isDark
                                  ? 'rgba(61, 220, 132, 0.14)'
                                  : 'rgba(10, 133, 53, 0.10)'
                                : isDark
                                ? 'rgba(255, 176, 32, 0.14)'
                                : 'rgba(146, 64, 14, 0.10)'
                              : rowChipBg,
                            borderColor: isSkipped
                              ? simSafe
                                ? isDark
                                  ? 'rgba(61, 220, 132, 0.45)'
                                  : 'rgba(10, 133, 53, 0.40)'
                                : isDark
                                ? 'rgba(255, 176, 32, 0.45)'
                                : 'rgba(146, 64, 14, 0.40)'
                              : 'transparent',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sfText,
                            {
                              color: isSkipped
                                ? simSafe
                                  ? textAccentColor
                                  : warnColor
                                : colors.textSecondary,
                              fontFamily: fontFamilyNames.bold,
                              fontSize: 11.5,
                            },
                          ]}
                        >
                          {day}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.sfText,
                            {
                              color: colors.text,
                              fontFamily: isSkipped ? fontFamilyNames.bold : fontFamilyNames.medium,
                              fontSize: 12,
                              marginTop: 2,
                            },
                          ]}
                        >
                          {isSkipped ? 'Skip' : 'Attend'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View
                style={[
                  styles.plannerImpactCard,
                  {
                    backgroundColor: isDark ? 'rgba(20, 22, 27, 0.90)' : 'rgba(255, 255, 255, 0.92)',
                    borderColor: rowDivider,
                  },
                ]}
              >
                <View style={styles.plannerImpactTop}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
                    onPress={() => {
                      try {
                        Haptics.selectionAsync();
                      } catch {}
                      setSimSubjectIdx((prev) => (prev === 0 ? 1 : 0));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Simulating ${simSubj.code}. Tap to switch subject.`}
                    style={[styles.simSubjectSwitch, { backgroundColor: rowChipBg }]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.sfText,
                        { color: colors.text, fontFamily: fontFamilyNames.semiBold, fontSize: 12 },
                      ]}
                    >
                      {simSubj.code} ⇄
                    </Text>
                  </TouchableOpacity>
                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      {
                        color: simSafe ? textAccentColor : warnColor,
                        fontFamily: fontFamilyNames.bold,
                        fontSize: 12.5,
                      },
                    ]}
                  >
                    {simBaseExact.toFixed(1)}% → {simPct.toFixed(1)}%
                  </Text>
                </View>

                <View
                  style={styles.cutoffBarWrap}
                  accessible={true}
                  accessibilityLabel={`Projected ${simPct.toFixed(1)} percent, target cutoff ${simSubj.target} percent`}
                >
                  <View style={[styles.cutoffBarTrack, { backgroundColor: rowChipBg }]}>
                    <Animated.View
                      style={[
                        styles.cutoffBarFill,
                        animatedCutoffStyle,
                        {
                          backgroundColor: simSafe ? textAccentColor : warnColor,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.cutoffTickMark,
                        {
                          left: `${simSubj.target}%`,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.55)',
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      styles.cutoffTickLabel,
                      {
                        left: `${Math.min(88, Math.max(12, simSubj.target))}%`,
                        color: colors.textMuted,
                        fontFamily: fontFamilyNames.semiBold,
                        fontSize: 10,
                      },
                    ]}
                  >
                    {simSubj.target}%
                  </Text>
                </View>

                <View style={styles.plannerImpactFooter}>
                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      { color: colors.textMuted, fontFamily: fontFamilyNames.medium, fontSize: 11.5 },
                    ]}
                  >
                    {otherSimSubj.code}: {otherSimStats.pctExact.toFixed(1)}%
                    {otherSubjectCount > 1 ? ` · +${otherSubjectCount - 1} more` : ''}
                  </Text>
                  <Text
                    style={[
                      styles.sfText,
                      {
                        color: simSafe ? textAccentColor : warnColor,
                        fontFamily: fontFamilyNames.semiBold,
                        fontSize: 11.5,
                      },
                    ]}
                  >
                    {simSafe
                      ? `Safe · +${simStats.safeSkips} ${simStats.safeSkips === 1 ? 'skip' : 'skips'}`
                      : `Recover · +${simStats.classesToRecover} ${simStats.classesToRecover === 1 ? 'class' : 'classes'}`}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
};

interface PaywallPlanCardProps {
  plan: SubscriptionPlan;
  selected: boolean;
  onPress: () => void;
  isDark: boolean;
  textAccentColor: string;
  reducedMotion: boolean;
}

const PaywallPlanCard: React.FC<PaywallPlanCardProps> = ({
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

  const selectedBg = isDark ? 'rgba(61, 220, 132, 0.12)' : 'rgba(10, 133, 53, 0.08)';
  const selectedBorder = isDark ? 'rgba(61, 220, 132, 0.55)' : 'rgba(10, 133, 53, 0.55)';
  const unselectedRing = isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(0, 0, 0, 0.20)';

  return (
    <Animated.View style={[styles.planCardWrap, animStyle]}>
      <TouchableOpacity
        activeOpacity={0.9}
        delayPressIn={0}
        onPressIn={() => {
          if (!reducedMotion) {
            pressScale.set(withSpring(0.98, SPRING_PRESS));
          }
        }}
        onPressOut={() => {
          if (!reducedMotion) {
            pressScale.set(withSpring(1, SPRING_PRESS));
          }
        }}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        accessibilityLabel={[
          plan.name,
          plan.trialNote,
          `${plan.price} per ${plan.duration}`,
          plan.monthlyEquivalent,
          plan.badge,
        ]
          .filter(Boolean)
          .join(', ')}
        style={[
          styles.planCard,
          {
            backgroundColor: selected ? selectedBg : colors.card,
            borderColor: selected ? selectedBorder : colors.cardBorder,
          },
        ]}
      >
        {plan.badge && (
          <View
            style={[
              styles.saveBadgeFloating,
              { backgroundColor: SOLID_GREEN_FILL },
            ]}
          >
            <Text
              style={[
                styles.sfText,
                { color: '#FFFFFF', fontFamily: fontFamilyNames.extraBold, fontSize: 10 },
              ]}
            >
              {plan.badge.toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.planTopRow}>
          <View style={styles.planTitleGroup}>
            <View
              style={[
                styles.radioDotOuter,
                {
                  borderColor: selected ? SOLID_GREEN_FILL : unselectedRing,
                  backgroundColor: selected ? SOLID_GREEN_FILL : 'transparent',
                },
              ]}
            >
              {selected && <CheckIcon size={10} color="#FFFFFF" strokeWidth={3} />}
            </View>
            <Text
              style={[
                styles.sfText,
                { color: colors.text, fontFamily: fontFamilyNames.bold, fontSize: 13 },
              ]}
            >
              {plan.name}
            </Text>
          </View>
          {plan.originalPrice && (
            <Text
              numberOfLines={1}
              style={[
                styles.sfText,
                styles.tabular,
                {
                  color: colors.textSecondary,
                  fontFamily: fontFamilyNames.medium,
                  fontSize: 11.5,
                  textDecorationLine: 'line-through',
                },
              ]}
            >
              {plan.originalPrice}
            </Text>
          )}
        </View>

        <View style={styles.planPriceRow}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.sfText,
              styles.tabular,
              {
                color: colors.text,
                fontFamily: fontFamilyNames.extraBold,
                fontSize: 24,
                letterSpacing: -0.6,
              },
            ]}
          >
            {plan.price}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.sfText,
              {
                color: colors.textSecondary,
                fontFamily: fontFamilyNames.medium,
                fontSize: 12,
              },
            ]}
          >
            {plan.periodSuffix}
          </Text>
        </View>

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.sfText,
            styles.tabular,
            {
              color: selected ? textAccentColor : colors.textSecondary,
              fontFamily: selected ? fontFamilyNames.semiBold : fontFamilyNames.medium,
              fontSize: 12,
              marginTop: 2,
            },
          ]}
        >
          {plan.trialNote ? (
            <>
              <Text style={{ fontFamily: fontFamilyNames.bold, color: textAccentColor }}>
                {plan.trialNote}
              </Text>
              {` · ${plan.monthlyEquivalent}`}
            </>
          ) : (
            `${plan.duration} · ${plan.monthlyEquivalent}`
          )}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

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
  const globalTargetPct = useAttendanceStore((state) => state.settings.globalTargetPct);
  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.archivedAt),
    [subjects]
  );
  const activeSubjectCount = activeSubjects.length;
  const atRiskCount = useMemo(() => {
    let count = 0;
    for (const sub of activeSubjects) {
      let present = sub.baselinePresent;
      let absent = sub.baselineAbsent;
      for (const sess of sessions) {
        if (sess.subjectId === sub.id) {
          if (sess.status === 'present') present += 1;
          else if (sess.status === 'absent') absent += 1;
        }
      }
      if (present + absent === 0) continue;
      const target = sub.targetPct ?? globalTargetPct ?? 75;
      const stats = calcPreviewStats(present, absent, target);
      if (!stats.safe || stats.safeSkips <= 1) {
        count += 1;
      }
    }
    return count;
  }, [activeSubjects, globalTargetPct, sessions]);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('yearly');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
      }
    };
  }, []);

  const ctaScale = useSharedValue(1);
  const ctaAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.get() }],
  }));

  const isPlannerSource = params.source === 'planner';
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const textAccentColor = isDark ? '#3DDC84' : '#08732D';
  const iconTintBg = isDark ? 'rgba(61, 220, 132, 0.14)' : 'rgba(10, 133, 53, 0.10)';
  const activePlan = PLANS[selectedPlan];

  const headline = isUnlocking
    ? 'Welcome to Bound Pro.'
    : isPro
    ? 'Bound Pro is active.'
    : isPlannerSource
    ? 'Simulate every subject first.'
    : 'Know before you skip.';

  const subtitle = isUnlocking
    ? 'Planner and both home screen widgets (5×2 & 2×2) are unlocked.'
    : isPro
    ? 'Planner and both home screen widgets (5×2 & 2×2) are unlocked.'
    : isPlannerSource
    ? 'Check multi-day trips, classes to recover, and 1-tap home widgets.'
    : atRiskCount > 0
    ? activeSubjectCount > 1
      ? `See how multi-day trips affect your ${globalTargetPct ?? 75}% target across ${activeSubjectCount} subjects.`
      : `See how multi-day trips affect your ${globalTargetPct ?? 75}% target and log in 1 tap.`
    : activeSubjectCount > 1
    ? `Test trips across all ${activeSubjectCount} subjects and log attendance from your home screen.`
    : 'Test trips across all subjects and log attendance from your home screen.';

  const handleSelectPlan = (planId: PlanId) => {
    if (planId === selectedPlan || isUnlocking) return;
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedPlan(planId);
  };

  const handleTogglePro = (targetState: boolean) => {
    if (isUnlocking) return;

    try {
      Haptics.notificationAsync(
        targetState
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
    } catch {}

    setPro(targetState);

    if (targetState) {
      setIsUnlocking(true);
      if (!shouldReduceMotion) {
        ctaScale.set(
          withSequence(
            withSpring(0.97, { duration: 110, dampingRatio: 1 }),
            withSpring(1, SPRING_PRESS)
          )
        );
      }
      const holdMs = shouldReduceMotion ? 600 : 1200;
      dismissTimerRef.current = setTimeout(() => {
        toast.success('Bound Pro Activated!', {
          description: isPlannerSource
            ? 'Attendance Planner is now unlocked across every subject.'
            : 'Your 5×2 & 2×2 Home Screen Widgets are now unlocked.',
        });
        router.back();
      }, holdMs);
    } else {
      toast.info('Bound Pro Deactivated', {
        description: isPlannerSource
          ? 'Attendance Planner is back in free preview mode.'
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

  const showOutlinedDebugState = isPro && !isUnlocking;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.container, { backgroundColor: colors.canvas }]}
    >
      {/* Top Bar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoRingAnchor}>
            <UnlockRingPulse
              trigger={isUnlocking}
              color={textAccentColor}
              reducedMotion={shouldReduceMotion}
            />
            <BoundLogo size={28} />
          </View>
          <View style={styles.brandTitleRow}>
            <Text
              style={[
                styles.sfText,
                {
                  color: colors.text,
                  fontFamily: fontFamilyNames.bold,
                  fontSize: 17,
                  letterSpacing: -0.3,
                },
              ]}
            >
              Bound
            </Text>
            <View
              style={[
                styles.proPillBadge,
                {
                  backgroundColor: iconTintBg,
                  borderColor: isDark ? 'rgba(61, 220, 132, 0.4)' : 'rgba(10, 133, 53, 0.3)',
                },
              ]}
            >
              <Text
                style={[
                  styles.sfText,
                  {
                    color: textAccentColor,
                    fontFamily: fontFamilyNames.extraBold,
                    fontSize: 10,
                    letterSpacing: 0.7,
                  },
                ]}
              >
                PRO
              </Text>
            </View>
          </View>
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
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <CloseIcon size={17} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Scrollable Upper Content (Header Copy, 2-Slide Hero Preview, Feature Rows) */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={isUnlocking ? 'unlocking' : isPro ? 'pro' : 'locked'}
          entering={shouldReduceMotion ? undefined : FadeIn.duration(220)}
          style={styles.headlineBlock}
        >
          {atRiskCount > 0 && !isPro && !isUnlocking && (
            <View
              style={[
                styles.riskBadgePill,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 176, 32, 0.14)'
                    : 'rgba(180, 83, 9, 0.10)',
                  borderColor: isDark
                    ? 'rgba(255, 176, 32, 0.35)'
                    : 'rgba(180, 83, 9, 0.28)',
                },
              ]}
            >
              <Text
                style={[
                  styles.sfText,
                  {
                    color: isDark ? '#FFB020' : '#92400E',
                    fontFamily: fontFamilyNames.bold,
                    fontSize: 11,
                  },
                ]}
              >
                {atRiskCount} {atRiskCount === 1 ? 'subject' : 'subjects'} near cutoff
              </Text>
            </View>
          )}
          <Text
            accessibilityRole="header"
            style={[
              styles.sfText,
              {
                color: colors.text,
                fontFamily: fontFamilyNames.extraBold,
                fontSize: 28,
                lineHeight: 33,
                letterSpacing: -0.65,
              },
            ]}
          >
            {headline}
          </Text>
          <Text
            style={[
              styles.sfText,
              {
                color: colors.textSecondary,
                fontFamily: fontFamilyNames.medium,
                fontSize: 14,
                lineHeight: 19,
                marginTop: 5,
              },
            ]}
          >
            {subtitle}
          </Text>
        </Animated.View>

        {/* 2-Slide Swipeable Hero Preview with Ambient Theme Gradient */}
        <PaywallHeroCarousel
          initialSlide={isPlannerSource ? 1 : 0}
          isDark={isDark}
          isUnlocking={isUnlocking}
          textAccentColor={textAccentColor}
          reducedMotion={shouldReduceMotion}
        />

        {/* Free vs Pro Comparison Card */}
        <View
          style={[
            styles.compareCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[styles.compareProBg, { backgroundColor: iconTintBg }]}
          />

          {/* Header Row */}
          <View style={[styles.compareRow, styles.compareHeaderRow]}>
            <Text
              style={[
                styles.sfText,
                styles.compareLabelCol,
                {
                  color: colors.textMuted,
                  fontFamily: fontFamilyNames.semiBold,
                  fontSize: 11.5,
                  letterSpacing: 0.6,
                },
              ]}
            >
              WHAT YOU UNLOCK
            </Text>
            <Text
              style={[
                styles.sfText,
                styles.compareTierCol,
                {
                  color: colors.textMuted,
                  fontFamily: fontFamilyNames.semiBold,
                  fontSize: 11.5,
                  textAlign: 'center',
                },
              ]}
            >
              Free
            </Text>
            <View style={styles.compareProCol}>
              <Text
                style={[
                  styles.sfText,
                  { color: textAccentColor, fontFamily: fontFamilyNames.extraBold, fontSize: 11.5 },
                ]}
              >
                Pro
              </Text>
            </View>
          </View>

          {[
            {
              key: 'sim',
              label: 'Multi-day trip & skip forecast',
              free: '1 subj',
              pro: activeSubjectCount > 1 ? `All ${activeSubjectCount}` : 'All',
            },
            { key: 'recover', label: 'Exact classes needed to recover', free: '—', pro: 'check' },
            { key: 'today', label: '5×2 Home screen 1-tap log', free: 'In-app', pro: 'check' },
            { key: 'widgets', label: '2×2 Live subject cutoff widget', free: '—', pro: 'check' },
          ].map((row) => (
            <View
              key={row.key}
              style={[
                styles.compareRow,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
              ]}
            >
              <Text
                numberOfLines={2}
                style={[
                  styles.sfText,
                  styles.compareLabelCol,
                  { color: colors.text, fontFamily: fontFamilyNames.medium, fontSize: 13 },
                ]}
              >
                {row.label}
              </Text>

              <View
                style={styles.compareTierCol}
                accessible={true}
                accessibilityLabel={
                  row.free === '—'
                    ? 'Not included in Free'
                    : row.free === 'In-app'
                    ? 'In-app only in Free'
                    : `${row.free} included in Free`
                }
              >
                <Text
                  style={[
                    styles.sfText,
                    { color: colors.textMuted, fontFamily: fontFamilyNames.medium, fontSize: 11.5 },
                  ]}
                >
                  {row.free}
                </Text>
              </View>

              <View
                style={styles.compareProCol}
                accessible={true}
                accessibilityLabel={row.pro === 'check' ? 'Included in Pro' : `${row.pro} subjects included in Pro`}
              >
                {row.pro === 'check' ? (
                  <View
                    style={[
                      styles.proCheckDot,
                      {
                        backgroundColor: isDark
                          ? 'rgba(61, 220, 132, 0.22)'
                          : 'rgba(10, 133, 53, 0.14)',
                      },
                    ]}
                  >
                    <CheckIcon size={12} color={textAccentColor} strokeWidth={2.8} />
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.sfText,
                      { color: textAccentColor, fontFamily: fontFamilyNames.bold, fontSize: 12 },
                    ]}
                  >
                    {row.pro}
                  </Text>
                )}
              </View>
            </View>
          ))}
        </View>

        <Text
          style={[
            styles.sfText,
            styles.offlineTrustText,
            { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
          ]}
        >
          100% offline · No account needed · Cancel in 1 tap
        </Text>
      </ScrollView>

      {/* Bottom-Anchored Conversion Dock (Pricing Cards + Primary CTA + Trust Line + Utility Links) */}
      <View
        style={[
          styles.bottomDock,
          {
            backgroundColor: colors.canvas,
            borderTopColor: colors.divider,
            paddingBottom: Math.max(insets.bottom, 12),
            shadowColor: '#000000',
            shadowOpacity: isDark ? 0.28 : 0.06,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: -4 },
            elevation: 8,
          },
        ]}
      >
        <View accessibilityRole="radiogroup" style={styles.planRow}>
          <PaywallPlanCard
            plan={PLANS.semester}
            selected={selectedPlan === 'semester'}
            onPress={() => handleSelectPlan('semester')}
            isDark={isDark}
            textAccentColor={textAccentColor}
            reducedMotion={shouldReduceMotion}
          />
          <PaywallPlanCard
            plan={PLANS.yearly}
            selected={selectedPlan === 'yearly'}
            onPress={() => handleSelectPlan('yearly')}
            isDark={isDark}
            textAccentColor={textAccentColor}
            reducedMotion={shouldReduceMotion}
          />
        </View>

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
              onPress={() => handleTogglePro(!isPro)}
              accessibilityRole="button"
              accessibilityLabel={
                isUnlocking
                  ? 'Bound Pro unlocked'
                  : showOutlinedDebugState
                  ? 'Revert Bound Pro test mode'
                  : activePlan.ctaLabel
              }
              style={[
                styles.ctaButton,
                showOutlinedDebugState
                  ? {
                      backgroundColor: colors.card,
                      borderWidth: 1.5,
                      borderColor: textAccentColor,
                    }
                  : {
                      backgroundColor: SOLID_GREEN_FILL,
                    },
              ]}
            >
              <View style={styles.ctaContentStack}>
                <View style={styles.ctaContentRow}>
                  {isUnlocking && (
                    <UnlockCheckmarkIcon
                      active={isUnlocking}
                      color="#FFFFFF"
                      reducedMotion={shouldReduceMotion}
                    />
                  )}
                  <Text
                    style={[
                      styles.sfText,
                      styles.tabular,
                      {
                        color: showOutlinedDebugState ? textAccentColor : '#FFFFFF',
                        fontFamily: fontFamilyNames.bold,
                        fontSize: 15,
                      },
                    ]}
                  >
                    {isUnlocking
                      ? 'Unlocked · Bound Pro'
                      : showOutlinedDebugState
                      ? 'Pro Active · Tap to Revert Test'
                      : activePlan.ctaLabel}
                  </Text>
                </View>
                {selectedPlan === 'yearly' && !showOutlinedDebugState && !isUnlocking && (
                  <Text
                    style={[
                      styles.sfText,
                      {
                        color: '#FFFFFF',
                        fontFamily: fontFamilyNames.medium,
                        fontSize: 11,
                        marginTop: 1,
                      },
                    ]}
                  >
                    ₹0 due today · Cancel anytime
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </Animated.View>
          <UnlockParticleBurst
            trigger={isUnlocking}
            reducedMotion={shouldReduceMotion}
          />
        </View>

        <Text
          style={[
            styles.sfText,
            styles.trustText,
            { color: colors.textSecondary, fontFamily: fontFamilyNames.regular },
          ]}
        >
          {showOutlinedDebugState
            ? 'Device test mode · Tap above to preview locked state'
            : selectedPlan === 'yearly'
            ? `Today: ₹0 · Day 7: ₹149/yr. Auto-renews; cancel anytime in ${storeName}.`
            : `₹99 every 6 months. Auto-renews; cancel anytime in ${storeName}.`}
        </Text>

        {/* Utility Footer Row (48dp minimum tap targets) */}
        <View style={styles.utilityRow}>
          <TouchableOpacity
            onPress={handleRestore}
            disabled={isRestoring || isUnlocking}
            accessibilityRole="button"
            accessibilityLabel="Restore Purchases"
            accessibilityState={{ busy: isRestoring }}
            style={styles.utilityTapTarget}
          >
            <Text
              style={[
                styles.sfText,
                styles.utilityText,
                { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
              ]}
            >
              {isRestoring ? 'Checking...' : 'Restore'}
            </Text>
          </TouchableOpacity>

          <Text accessibilityElementsHidden={true} importantForAccessibility="no" style={[styles.utilityDot, { color: colors.textDim }]}>·</Text>

          <TouchableOpacity
            onPress={() => handleOpenPolicy('Terms of Service')}
            accessibilityRole="button"
            accessibilityLabel="Terms of Service"
            style={styles.utilityTapTarget}
          >
            <Text
              style={[
                styles.sfText,
                styles.utilityText,
                { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
              ]}
            >
              Terms
            </Text>
          </TouchableOpacity>

          <Text accessibilityElementsHidden={true} importantForAccessibility="no" style={[styles.utilityDot, { color: colors.textDim }]}>·</Text>

          <TouchableOpacity
            onPress={() => handleOpenPolicy('Privacy Policy')}
            accessibilityRole="button"
            accessibilityLabel="Privacy Policy"
            style={styles.utilityTapTarget}
          >
            <Text
              style={[
                styles.sfText,
                styles.utilityText,
                { color: colors.textSecondary, fontFamily: fontFamilyNames.medium },
              ]}
            >
              Privacy
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  sfText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: fontFamilyNames.regular,
      default: undefined,
    }),
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  proPillBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  logoRingAnchor: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 10,
    gap: 8,
  },
  headlineBlock: {
    paddingTop: 2,
  },
  riskBadgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    marginBottom: 6,
  },
  previewCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  carouselScroll: {
    position: 'relative',
    zIndex: 1,
  },
  slidePane: {
    padding: 10,
  },
  widgetShell: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 11,
  },
  miniSubjectWidgetPill: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  miniWidgetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  miniWidgetDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  miniWidgetRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniBarTrack: {
    width: 40,
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  miniBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  widgetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  livePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderCurve: 'continuous',
  },
  widgetList: {
    gap: 8,
  },
  widgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 9,
    borderRadius: 16,
    borderCurve: 'continuous',
    gap: 10,
  },
  widgetRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  widgetTag: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  widgetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  widgetActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatIfPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderCurve: 'continuous',
  },
  dayStripRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayStripCell: {
    flex: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannerImpactCard: {
    marginTop: 2,
    padding: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 8,
  },
  plannerImpactTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  simSubjectSwitch: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderCurve: 'continuous',
  },
  cutoffBarWrap: {
    position: 'relative',
    paddingBottom: 13,
  },
  cutoffBarTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  cutoffBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  cutoffTickMark: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
  },
  cutoffTickLabel: {
    position: 'absolute',
    bottom: 0,
    marginLeft: -12,
  },
  plannerImpactFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  slideTabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  slideTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    paddingVertical: 6,
  },
  compareProBg: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    right: 10,
    width: 56,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 5,
    minHeight: 34,
  },
  compareHeaderRow: {
    minHeight: 28,
  },
  compareLabelCol: {
    flex: 1,
    paddingRight: 8,
  },
  compareTierCol: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareProCol: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proCheckDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineTrustText: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 2,
  },
  bottomDock: {
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'visible',
    zIndex: 10,
  },
  planRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
    marginBottom: 8,
  },
  planCardWrap: {
    flex: 1,
    overflow: 'visible',
  },
  planCard: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    padding: 12,
    position: 'relative',
    overflow: 'visible',
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 7,
  },
  planTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  radioDotOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBadgeFloating: {
    position: 'absolute',
    top: -10,
    right: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderCurve: 'continuous',
    zIndex: 5,
  },
  ctaStage: {
    position: 'relative',
    overflow: 'visible',
  },
  burstOrigin: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  ctaButton: {
    width: '100%',
    height: 54,
    borderRadius: 27,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaContentStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  trustText: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  utilityTapTarget: {
    minHeight: 48,
    minWidth: 52,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityText: {
    fontSize: 12.5,
  },
  utilityDot: {
    fontSize: 12.5,
  },
});
