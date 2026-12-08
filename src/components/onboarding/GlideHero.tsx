import React, { useEffect } from 'react';
import { View, Text } from 'react-native';
import Svg, { Path, Line, Circle } from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate,
  useReducedMotion,
} from 'react-native-reanimated';
import { useTheme } from '../../utils/theme';
import { onboardingStyles } from './constants';

interface GlideHeroProps {
  width: number;
}

/** Screen 1 hero illustration: paper plane soaring above the safety threshold. */
export const GlideHero: React.FC<GlideHeroProps> = ({ width }) => {
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const heroWidth = Math.min(320, width - 48);
  const heroHeight = 220;

  const entrance = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      entrance.value = 1;
      return;
    }
    entrance.value = withSpring(1, { damping: 14, stiffness: 180, mass: 0.8 });
  }, [entrance, reducedMotion]);

  const planeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: entrance.value,
    transform: [
      { translateX: interpolate(entrance.value, [0, 1], [-24, 0]) },
      { translateY: interpolate(entrance.value, [0, 1], [20, 0]) },
      { scale: interpolate(entrance.value, [0, 1], [0.85, 1]) },
    ],
  }));

  return (
    <View
      style={{
        width: heroWidth,
        height: heroHeight,
        alignSelf: 'center',
        marginVertical: 12,
      }}
    >
      {/* Background SVG: Aerodynamic trails and 75% Safe Threshold line */}
      <Svg width={heroWidth} height={heroHeight} viewBox="0 0 320 220">
        {/* Speed trail dashes */}
        <Path
          d="M 32 148 L 52 148 M 64 148 L 76 148"
          stroke={isDark ? 'rgba(30, 155, 255, 0.4)' : 'rgba(30, 155, 255, 0.35)'}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Path
          d="M 22 162 L 40 162 M 50 162 L 60 162"
          stroke={isDark ? 'rgba(255, 184, 0, 0.4)' : 'rgba(255, 184, 0, 0.35)'}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Path
          d="M 16 176 L 30 176 M 38 176 L 46 176"
          stroke={isDark ? 'rgba(61, 220, 132, 0.4)' : 'rgba(13, 138, 51, 0.35)'}
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Dynamic Curved Contrail 1: Sky Blue */}
        <Path
          d="M 86 148 C 130 148, 165 136, 198 108 C 220 89, 238 74, 250 64"
          stroke="#1E9BFF"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />

        {/* Dynamic Curved Contrail 2: Vibrant Amber/Gold */}
        <Path
          d="M 70 162 C 118 162, 155 149, 188 120 C 210 101, 228 86, 240 76"
          stroke="#FFB800"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />

        {/* Dynamic Curved Contrail 3: Emerald Green */}
        <Path
          d="M 56 176 C 106 176, 145 162, 178 132 C 200 113, 218 98, 230 88"
          stroke="#3DDC84"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />

        {/* Horizontal Safety Threshold Line */}
        <Line
          x1={24}
          y1={194}
          x2={296}
          y2={194}
          stroke={isDark ? '#3DDC84' : '#0D8A33'}
          strokeWidth={2}
          strokeDasharray="5 5"
          strokeOpacity={0.8}
        />
      </Svg>

      {/* Paper Airplane */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 14,
            right: 22,
            width: 90,
            height: 75,
          },
          planeAnimatedStyle,
        ]}
      >
        <Svg width={90} height={75} viewBox="0 0 90 75">
          {/* Keel / Underside fold shadow */}
          <Path d="M 34 42 L 22 58 L 16 50 Z" fill="#94A3B8" />
          {/* Bottom Wing (downside facet) */}
          <Path d="M 82 18 L 22 58 L 62 66 Z" fill="#E2E8F0" />
          {/* Center Crease (spine shadow facet) */}
          <Path d="M 82 18 L 34 42 L 22 58 Z" fill="#CBD5E1" />
          {/* Top Wing (main highlighted facet) */}
          <Path d="M 82 18 L 18 14 L 34 42 Z" fill="#FFFFFF" />

          {/* Fold outline accents */}
          <Line x1={82} y1={18} x2={22} y2={58} stroke="rgba(100, 116, 139, 0.4)" strokeWidth={1} />
          <Line x1={82} y1={18} x2={18} y2={14} stroke="rgba(100, 116, 139, 0.3)" strokeWidth={1} />

          {/* Micro Emerald Safe Badge on Upper Wing */}
          <Circle cx={44} cy={27} r={6.5} fill="#3DDC84" />
          <Path
            d="M 41.5 27 L 43.5 29 L 46.5 25"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Animated.View>

      {/* 75% SAFE THRESHOLD Badge */}
      <View
        style={{
          position: 'absolute',
          bottom: 4,
          alignSelf: 'center',
          backgroundColor: isDark ? 'rgba(6, 38, 18, 0.85)' : 'rgba(235, 252, 242, 0.95)',
          borderColor: isDark ? 'rgba(61, 220, 132, 0.45)' : 'rgba(13, 138, 51, 0.4)',
          borderWidth: 1,
          borderRadius: 999,
          paddingHorizontal: 12,
          paddingVertical: 3,
        }}
      >
        <Text
          style={[
            onboardingStyles.sfText,
            onboardingStyles.tabular,
            { color: isDark ? '#3DDC84' : '#0D8A33' },
          ]}
          className="text-[11px] font-extrabold tracking-widest text-center uppercase"
        >
          75% Safe Threshold
        </Text>
      </View>
    </View>
  );
};
