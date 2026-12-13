import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Platform,
  StyleSheet,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Haptics } from '../utils/haptics';
import { Session, Subject, AttendanceStatus } from '../types';
import { useTheme } from '../utils/theme';
import { formatTime12h, formatTimeRange12h } from '../domain/attendance';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CircleCheckIcon,
  CircleXIcon,
  CircleMinusIcon,
} from './icons';
import { SubjectDuotoneIcon } from './icons/SubjectDuotoneIcon';

const EMIL_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

interface ActionPressButtonProps {
  onPress: () => void;
  label: string;
  buttonStyle: any;
  textStyle: any;
  marginClass?: string;
  icon?: React.ReactNode;
}

const ActionPressButton: React.FC<ActionPressButtonProps> = ({
  onPress,
  label,
  buttonStyle,
  textStyle,
  marginClass = '',
  icon,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const onPressIn = () => {
    if (shouldReduceMotion) return;
    scale.set(withTiming(0.95, { duration: 110, easing: EMIL_EASE_OUT }));
  };

  const onPressOut = () => {
    if (shouldReduceMotion) return;
    scale.set(withTiming(1, { duration: 140, easing: EMIL_EASE_OUT }));
  };

  return (
    <Animated.View
      style={[{ flex: 1 }, animatedStyle]}
      className={marginClass}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Mark as ${label}`}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={onPress}
        style={[
          styles.actionButton,
          {
            borderRadius: 999,
            borderCurve: 'continuous',
            minHeight: 44,
          },
          buttonStyle,
        ]}
        className="py-2.5 px-2 flex-row items-center justify-center"
      >
        {icon && <View className="mr-1">{icon}</View>}
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.sfText, textStyle, { fontSize: 11.5 }]}
          className="font-bold"
        >
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

interface ClassCardProps {
  session: Session;
  subject?: Subject;
  primaryLabel?: 'name' | 'code';
  bufferLabel?: string;
  bufferTier?: 'safe' | 'warning' | 'danger' | 'neutral';
  onMark: (status: AttendanceStatus) => void;
}

export const ClassCard: React.FC<ClassCardProps> = ({
  session,
  subject,
  primaryLabel = 'name',
  bufferLabel,
  bufferTier,
  onMark,
}) => {
  const { colors, isDark } = useTheme();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [isExpanded, setIsExpanded] = useState(session.status === null);
  const lastMarkTime = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const foldTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync expanded state if session changes (e.g. date flipping)
  useEffect(() => {
    setIsExpanded(session.status === null);
  }, [session.id]);

  // Clean up any pending auto-fold timers on unmount
  useEffect(() => {
    return () => {
      if (foldTimeoutRef.current) {
        clearTimeout(foldTimeoutRef.current);
      }
    };
  }, []);

  const title =
    primaryLabel === 'code' && subject?.code
      ? subject.code
      : subject?.name || 'Unknown Class';

  const subjectColor = subject?.color || '#1FB45A';

  const handleMark = (status: AttendanceStatus) => {
    const now = Date.now();
    if (lastMarkTime.current.id === session.id && now - lastMarkTime.current.time < 350) {
      return;
    }
    lastMarkTime.current = { id: session.id, time: now };
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onMark(status);

    // Cancel any previous pending fold
    if (foldTimeoutRef.current) {
      clearTimeout(foldTimeoutRef.current);
    }

    // Auto-fold the card with a slight confirmation pause so user sees their tap register
    foldTimeoutRef.current = setTimeout(() => {
      setIsExpanded(false);
      foldTimeoutRef.current = null;
    }, 180);
  };

  const renderCollapsedBadge = () => {
    if (session.status === 'present') {
      return (
        <View
          style={{
            borderRadius: 12,
            borderCurve: 'continuous',
            backgroundColor: colors.presentBadgeBg,
          }}
          className="flex-row items-center px-2.5 py-1"
        >
          <View className="mr-1.5">
            <CircleCheckIcon size={12} color={colors.presentBadgeText} />
          </View>
          <Text
            style={[styles.sfText, { color: colors.presentBadgeText }]}
            className="text-xs font-semibold"
          >
            Present
          </Text>
        </View>
      );
    }
    if (session.status === 'absent') {
      return (
        <View
          style={{
            borderRadius: 12,
            borderCurve: 'continuous',
            backgroundColor: colors.absentBadgeBg,
          }}
          className="flex-row items-center px-2.5 py-1"
        >
          <View className="mr-1.5">
            <CircleXIcon size={12} color={colors.absentBadgeText} />
          </View>
          <Text
            style={[styles.sfText, { color: colors.absentBadgeText }]}
            className="text-xs font-semibold"
          >
            Absent
          </Text>
        </View>
      );
    }
    if (session.status === 'cancelled') {
      return (
        <View
          style={{
            borderRadius: 12,
            borderCurve: 'continuous',
            backgroundColor: colors.cancelledBadgeBg,
          }}
          className="flex-row items-center px-2.5 py-1"
        >
          <View className="mr-1.5">
            <CircleMinusIcon size={12} color={colors.cancelledBadgeText} />
          </View>
          <Text
            style={[styles.sfText, { color: colors.cancelledBadgeText }]}
            className="text-xs font-semibold"
          >
            Cancelled
          </Text>
        </View>
      );
    }
    return (
      <View className="flex-row items-center space-x-1">
        <Text
          style={[styles.sfText, { color: colors.textMuted }]}
          className="text-xs font-medium mr-1"
        >
          Unmarked
        </Text>
        {isExpanded ? (
          <ChevronUpIcon size={14} color={colors.textMuted} />
        ) : (
          <ChevronDownIcon size={14} color={colors.textMuted} />
        )}
      </View>
    );
  };

  const headerScale = useSharedValue(1);

  const headerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: headerScale.get() }],
  }));

  const onHeaderPressIn = () => {
    if (shouldReduceMotion) return;
    headerScale.set(withTiming(0.985, { duration: 110, easing: EMIL_EASE_OUT }));
  };

  const onHeaderPressOut = () => {
    if (shouldReduceMotion) return;
    headerScale.set(withTiming(1, { duration: 140, easing: EMIL_EASE_OUT }));
  };

  const toggleExpand = () => {
    if (foldTimeoutRef.current) {
      clearTimeout(foldTimeoutRef.current);
      foldTimeoutRef.current = null;
    }
    Haptics.selectionAsync();
    setIsExpanded(!isExpanded);
  };

  return (
    <Animated.View
      layout={
        shouldReduceMotion
          ? undefined
          : LinearTransition.duration(200).easing(EMIL_EASE_OUT)
      }
      style={[
        styles.cardContainer,
        {
          borderRadius: 24,
          borderCurve: 'continuous',
          backgroundColor: colors.card,
          shadowColor: colors.cardShadow,
        },
        headerAnimatedStyle,
      ]}
      className="mx-4 my-1.5 p-4"
    >
      {/* Header Row */}
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${formatTime12h(session.startTime)} to ${formatTime12h(session.endTime)}, currently ${session.status || 'unmarked'}. Tap to ${isExpanded ? 'collapse' : 'expand'} actions.`}
        accessibilityState={{ expanded: isExpanded }}
        onPressIn={onHeaderPressIn}
        onPressOut={onHeaderPressOut}
        onPress={toggleExpand}
        className="flex-row items-center justify-between"
      >
        <View className="flex-row items-center space-x-3 flex-1">
          {/* Subject Color Icon Badge */}
          <View
            style={{
              backgroundColor: subjectColor,
              borderRadius: 14,
              borderCurve: 'continuous',
              shadowColor: subjectColor,
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.4,
              shadowRadius: 4,
              flexShrink: 0,
            }}
            className="w-10 h-10 items-center justify-center mr-3"
          >
            <SubjectDuotoneIcon
              name={subject?.name || title}
              code={subject?.code}
              size={20}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
            <Text
              style={[
                styles.titleText,
                { letterSpacing: -0.2, color: colors.text },
              ]}
              className="text-[16px] font-semibold"
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
            <View className="flex-row items-center mt-0.5 flex-wrap">
              <Text
                style={[
                  styles.sfText,
                  { letterSpacing: 0.1, color: colors.textMuted },
                ]}
                className="text-[12px] mr-2"
              >
                {formatTimeRange12h(session.startTime, session.endTime)}
              </Text>
              {bufferLabel && (
                <View
                  style={{
                    backgroundColor:
                      bufferTier === 'safe'
                        ? isDark ? 'rgba(61, 220, 132, 0.15)' : 'rgba(13, 138, 51, 0.12)'
                        : bufferTier === 'warning'
                        ? isDark ? 'rgba(255, 176, 32, 0.18)' : 'rgba(178, 106, 0, 0.14)'
                        : bufferTier === 'danger'
                        ? isDark ? 'rgba(255, 107, 114, 0.18)' : 'rgba(209, 50, 58, 0.14)'
                        : isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                    borderRadius: 999,
                    paddingHorizontal: 7,
                    paddingVertical: 1.5,
                  }}
                >
                  <Text
                    style={[
                      styles.sfText,
                      {
                        color:
                          bufferTier === 'safe'
                            ? isDark ? '#3DDC84' : '#0D8A33'
                            : bufferTier === 'warning'
                            ? isDark ? '#FFB020' : '#B26A00'
                            : bufferTier === 'danger'
                            ? isDark ? '#FF6B72' : '#D1323A'
                            : colors.textSecondary,
                        fontSize: 10.5,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {bufferLabel}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Right side Badge / Chevron */}
        <View style={{ flexShrink: 0 }}>{renderCollapsedBadge()}</View>
      </TouchableOpacity>

      {/* Expanded Actions Row */}
      {isExpanded && (
        <Animated.View
          entering={
            shouldReduceMotion
              ? undefined
              : FadeIn.duration(180).easing(EMIL_EASE_OUT)
          }
          exiting={shouldReduceMotion ? undefined : FadeOut.duration(120)}
          style={{ borderTopColor: colors.divider }}
          className="flex-row items-center justify-between mt-4 pt-3 border-t space-x-2"
        >
          {/* Present Button */}
          <ActionPressButton
            label="Present"
            icon={
              <CircleCheckIcon
                size={13}
                color={
                  session.status === 'present'
                    ? colors.presentBadgeText
                    : colors.textSecondary
                }
              />
            }
            marginClass="mr-1.5"
            onPress={() => handleMark('present')}
            buttonStyle={{
              backgroundColor:
                session.status === 'present'
                  ? colors.presentBadgeBg
                  : colors.actionBg,
            }}
            textStyle={{
              color:
                session.status === 'present'
                  ? colors.presentBadgeText
                  : colors.textSecondary,
            }}
          />

          {/* Absent Button */}
          <ActionPressButton
            label="Absent"
            icon={
              <CircleXIcon
                size={13}
                color={
                  session.status === 'absent'
                    ? colors.absentBadgeText
                    : colors.textSecondary
                }
              />
            }
            marginClass="mx-1.5"
            onPress={() => handleMark('absent')}
            buttonStyle={{
              backgroundColor:
                session.status === 'absent'
                  ? colors.absentBadgeBg
                  : colors.actionBg,
            }}
            textStyle={{
              color:
                session.status === 'absent'
                  ? colors.absentBadgeText
                  : colors.textSecondary,
            }}
          />

          {/* Cancel Button */}
          <ActionPressButton
            label="Cancel"
            icon={
              <CircleMinusIcon
                size={13}
                color={
                  session.status === 'cancelled'
                    ? colors.cancelledBadgeText
                    : colors.textSecondary
                }
              />
            }
            marginClass="ml-1.5"
            onPress={() => handleMark('cancelled')}
            buttonStyle={{
              backgroundColor:
                session.status === 'cancelled'
                  ? colors.cancelledBadgeBg
                  : colors.actionBg,
            }}
            textStyle={{
              color:
                session.status === 'cancelled'
                  ? colors.cancelledBadgeText
                  : colors.textSecondary,
            }}
          />
        </Animated.View>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },
  actionButton: {},
  titleText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_700Bold',
      default: undefined,
    }),
  },
  sfText: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Figtree_600SemiBold',
      default: undefined,
    }),
  },
});
