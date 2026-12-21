import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { CheckIcon } from '../icons';

// High-contrast emerald tokens for WCAG AA/AAA inside paywall surfaces
export const SOLID_GREEN_FILL = '#0A8535';
export const PAYWALL_ACCENT_DARK = '#3DDC84';
export const PAYWALL_ACCENT_LIGHT = '#08732D';
export const PAYWALL_ON_BRIGHT_GREEN = '#06210F';
export const SPRING_PRESS = { duration: 260, dampingRatio: 1 };
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

// Single-accent emerald + neutral white burst (respects brand color lock)
const BURST_PARTICLES = [
  { dx: -116, dy: -40, size: 7, color: '#3DDC84', pill: false, delay: 0 },
  { dx: -92, dy: -78, size: 7, color: '#0A8535', pill: true, delay: 16 },
  { dx: -62, dy: -102, size: 6, color: '#FFFFFF', pill: false, delay: 8 },
  { dx: -28, dy: -114, size: 7, color: '#3DDC84', pill: true, delay: 22 },
  { dx: -4, dy: -90, size: 6, color: '#FFFFFF', pill: false, delay: 12 },
  { dx: 24, dy: -110, size: 7, color: '#0A8535', pill: false, delay: 18 },
  { dx: 56, dy: -98, size: 7, color: '#3DDC84', pill: true, delay: 6 },
  { dx: 88, dy: -74, size: 6, color: '#FFFFFF', pill: false, delay: 24 },
  { dx: 114, dy: -46, size: 7, color: '#3DDC84', pill: true, delay: 14 },
  { dx: 126, dy: -16, size: 6, color: '#0A8535', pill: false, delay: 4 },
] as const;

export const UnlockRingPulse: React.FC<{
  trigger: boolean;
  color: string;
  reducedMotion: boolean;
}> = ({ trigger, color, reducedMotion }) => {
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
        withTiming(0.7, { duration: 100, easing: EASE_OUT }),
        withTiming(0, { duration: 480, easing: EASE_OUT })
      )
    );
    scale.set(0.95);
    scale.set(withTiming(1.75, { duration: 540, easing: EASE_OUT }));
  }, [trigger, reducedMotion, opacity, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  if (reducedMotion) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.ring, { borderColor: color }, style]}
    />
  );
};

export const UnlockCheckmarkIcon: React.FC<{
  active: boolean;
  color: string;
  reducedMotion: boolean;
}> = ({ active, color, reducedMotion }) => {
  const scale = useSharedValue(0.85);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      scale.set(0.85);
      opacity.set(0);
      return;
    }
    opacity.set(reducedMotion ? 1 : withTiming(1, { duration: 160, easing: EASE_OUT }));
    scale.set(reducedMotion ? 1 : withSpring(1, { duration: 240, dampingRatio: 0.9 }));
  }, [active, reducedMotion, opacity, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={style}>
      <CheckIcon size={17} color={color} strokeWidth={2.7} />
    </Animated.View>
  );
};

export const UnlockCtaHalo: React.FC<{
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
        withTiming(0.65, { duration: 90, easing: EASE_OUT }),
        withTiming(0, { duration: 420, easing: EASE_OUT })
      )
    );
    scaleX.set(withTiming(1.06, { duration: 460, easing: EASE_OUT }));
    scaleY.set(withTiming(1.32, { duration: 460, easing: EASE_OUT }));
  }, [trigger, reducedMotion, opacity, scaleX, scaleY]);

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
        styles.ctaHalo,
        { borderColor: color },
        style,
      ]}
    />
  );
};

const ParticleMark: React.FC<{
  spec: (typeof BURST_PARTICLES)[number];
  trigger: boolean;
  reducedMotion: boolean;
}> = ({ spec, trigger, reducedMotion }) => {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reducedMotion) {
      cancelAnimation(progress);
      progress.set(0);
      return;
    }
    progress.set(0);
    progress.set(
      withDelay(spec.delay, withTiming(1, { duration: 580, easing: EASE_OUT }))
    );
    return () => cancelAnimation(progress);
  }, [trigger, reducedMotion, spec.delay, progress]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (p <= 0 || p >= 1) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.75 }] };
    }
    const opacity = p < 0.16 ? p / 0.16 : 1 - (p - 0.16) / 0.84;
    const scale = 0.78 + 0.35 * Math.sin(p * Math.PI);
    return {
      opacity,
      transform: [
        { translateX: spec.dx * p },
        { translateY: spec.dy * p + 18 * p * p },
        { scale },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: spec.pill ? spec.size * 1.55 : spec.size,
          height: spec.size * (spec.pill ? 0.85 : 1),
          borderRadius: 999,
          backgroundColor: spec.color,
        },
        animStyle,
      ]}
    />
  );
};

export const UnlockParticleBurst: React.FC<{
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

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
  },
  ctaHalo: {
    borderRadius: 28,
    borderWidth: 2,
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
});
