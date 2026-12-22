import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Platform,
  StyleSheet,
} from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Haptics } from '../utils/haptics';
import { HomeIcon, SubjectsIcon, StatsIcon } from './icons';
import { useTheme } from '../utils/theme';
import { fontFamilyNames } from '../utils/typography';

const EMIL_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const TAB_WIDTH = 94;
const TAB_GAP = 4;
const TAB_STEP = TAB_WIDTH + TAB_GAP;
const NAV_HORIZONTAL_PADDING = 7;

interface NavTabItemProps {
  label: string;
  isActive: boolean;
  onPress: () => void;
  renderIcon: (color: string) => React.ReactNode;
  activeTextColor: string;
  inactiveTextColor: string;
  iconColor: string;
  reducedMotion: boolean;
}

const NavTabItem: React.FC<NavTabItemProps> = ({
  label,
  isActive,
  onPress,
  renderIcon,
  activeTextColor,
  inactiveTextColor,
  iconColor,
  reducedMotion,
}) => {
  const scale = useSharedValue(1);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const onPressIn = () => {
    if (reducedMotion) return;
    scale.set(withTiming(0.96, { duration: 110, easing: EMIL_EASE_OUT }));
  };

  const onPressOut = () => {
    if (reducedMotion) return;
    scale.set(withTiming(1, { duration: 140, easing: EMIL_EASE_OUT }));
  };

  return (
    <View style={styles.tabCell}>
      <Animated.View style={scaleStyle}>
        <TouchableOpacity
          activeOpacity={0.88}
          delayPressIn={0}
          accessibilityRole="tab"
          accessibilityLabel={`${label} tab`}
          accessibilityState={{ selected: isActive }}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onPress={onPress}
          style={styles.tabItem}
        >
          {renderIcon(iconColor)}
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[
              styles.tabLabel,
              {
                color: isActive ? activeTextColor : inactiveTextColor,
              },
            ]}
          >
            {label}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export const FloatingBottomNav: React.FC<Partial<BottomTabBarProps>> = ({
  state,
  emitter,
  navigateToTab,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;

  const activeRouteName = state ? state.routes[state.index]?.name : undefined;
  const isSubjects = activeRouteName
    ? activeRouteName === 'subjects'
    : pathname.includes('/subjects');
  const isStats = activeRouteName
    ? activeRouteName === 'stats'
    : pathname.includes('/stats');
  const isHome = activeRouteName
    ? activeRouteName === 'index'
    : !isSubjects && !isStats;
  const activeIndex = isHome ? 0 : isSubjects ? 1 : 2;

  const pillX = useSharedValue(activeIndex * TAB_STEP);

  useEffect(() => {
    const targetX = activeIndex * TAB_STEP;
    if (shouldReduceMotion) {
      pillX.set(targetX);
    } else {
      pillX.set(withTiming(targetX, { duration: 150, easing: EMIL_EASE_OUT }));
    }
  }, [activeIndex, shouldReduceMotion]);

  const activePillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
  }));

  const bottomOffset = Math.max(insets.bottom, 16);

  const handleNavigate = (
    routeName: 'index' | 'subjects' | 'stats',
    fallbackPath: '/(tabs)' | '/(tabs)/subjects' | '/(tabs)/stats'
  ) => {
    Haptics.selectionAsync();
    if (state && emitter && navigateToTab) {
      const targetRoute = state.routes.find((r) => r.name === routeName);
      if (targetRoute) {
        const isFocused = state.routes[state.index]?.key === targetRoute.key;
        const event = emitter.emit({
          type: 'tabPress',
          target: targetRoute.key,
          canPreventDefault: true,
        });
        if (!isFocused && !event.defaultPrevented) {
          navigateToTab(targetRoute.key);
        }
        return;
      }
    }
    router.replace(fallbackPath);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerWrapper,
        {
          bottom: bottomOffset,
        },
      ]}
    >
      {/* Floating Shadow Wrapper: clean, soft, diffused elevation without clipping artifacts */}
      <View
        style={[
          styles.shadowWrapper,
          {
            shadowColor: colors.cardShadow,
            shadowOpacity: isDark ? 0.35 : 0.12,
          },
        ]}
      >
        {/* Navigation Container: Smooth capsule surface with backdrop blur */}
        <View
          style={[
            styles.container,
            {
              backgroundColor: colors.navBg,
              borderWidth: 1,
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(0, 0, 0, 0.09)',
            },
          ]}
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 70 : 85}
            tint={colors.blurTint}
            style={StyleSheet.absoluteFill}
          />

          {/* Tab Items Row: Balanced partitions with UI-thread sliding active pill */}
          <View style={styles.navRow}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePill,
                { backgroundColor: colors.navActiveBg },
                activePillStyle,
              ]}
            />

            {/* Home Tab */}
            <NavTabItem
              label="Home"
              isActive={isHome}
              onPress={() => handleNavigate('index', '/(tabs)')}
              activeTextColor={colors.navActiveText}
              inactiveTextColor={colors.navInactiveText}
              iconColor={isHome ? colors.navActiveIcon : colors.navInactiveIcon}
              reducedMotion={shouldReduceMotion}
              renderIcon={(color) => (
                <HomeIcon size={20} color={color} strokeWidth={2} />
              )}
            />

            {/* Subjects Tab */}
            <NavTabItem
              label="Subjects"
              isActive={isSubjects}
              onPress={() => handleNavigate('subjects', '/(tabs)/subjects')}
              activeTextColor={colors.navActiveText}
              inactiveTextColor={colors.navInactiveText}
              iconColor={isSubjects ? colors.navActiveIcon : colors.navInactiveIcon}
              reducedMotion={shouldReduceMotion}
              renderIcon={(color) => (
                <SubjectsIcon size={20} color={color} strokeWidth={2} />
              )}
            />

            {/* Stats Tab */}
            <NavTabItem
              label="Stats"
              isActive={isStats}
              onPress={() => handleNavigate('stats', '/(tabs)/stats')}
              activeTextColor={colors.navActiveText}
              inactiveTextColor={colors.navInactiveText}
              iconColor={isStats ? colors.navActiveIcon : colors.navInactiveIcon}
              reducedMotion={shouldReduceMotion}
              renderIcon={(color) => (
                <StatsIcon size={20} color={color} strokeWidth={2} />
              )}
            />
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  shadowWrapper: {
    alignSelf: 'center',
    borderRadius: 999,
    borderCurve: 'continuous',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 6,
  },
  container: {
    height: 64,
    borderRadius: 999,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  navRow: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: NAV_HORIZONTAL_PADDING,
    gap: TAB_GAP,
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    left: NAV_HORIZONTAL_PADDING,
    width: TAB_WIDTH,
    height: 50,
    borderRadius: 25,
    borderCurve: 'continuous',
  },
  tabCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItem: {
    height: 50,
    width: TAB_WIDTH,
    borderRadius: 25,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0,
  },
  tabLabel: {
    fontFamily: fontFamilyNames.bold,
    fontSize: 11,
    marginTop: 3,
    letterSpacing: -0.1,
    includeFontPadding: false,
    textAlign: 'center',
  },
});

export default FloatingBottomNav;