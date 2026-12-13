import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Platform, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Haptics } from '../../src/utils/haptics';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';
import { SubjectCard } from '../../src/components/SubjectCard';
import { SearchIcon, CloseIcon, SubjectsIcon, BookPlusIcon } from '../../src/components/icons';
import { useTheme } from '../../src/utils/theme';
import { fontFamilyNames } from '../../src/utils/typography';

export default function SubjectsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { getAllSubjectStats } = useAttendanceStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [sortMode, setSortMode] = useState<'lowest' | 'az'>('lowest');

  const statsList = getAllSubjectStats();

  const filteredStats = useMemo(() => {
    const base = !searchQuery.trim()
      ? statsList
      : statsList.filter((s) => {
          const q = searchQuery.toLowerCase();
          return (
            s.subject.name.toLowerCase().includes(q) ||
            s.subject.code.toLowerCase().includes(q)
          );
        });

    const sorted = [...base];
    if (sortMode === 'az') {
      sorted.sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    } else {
      sorted.sort((a, b) => {
        if (a.totalHeld === 0 && b.totalHeld > 0) return 1;
        if (a.totalHeld > 0 && b.totalHeld === 0) return -1;
        if (a.percentage !== b.percentage) return a.percentage - b.percentage;
        return a.subject.name.localeCompare(b.subject.name);
      });
    }
    return sorted;
  }, [statsList, searchQuery, sortMode]);

  const shouldGroup = filteredStats.length >= 6;
  const belowTargetStats = useMemo(
    () => (shouldGroup ? filteredStats.filter((s) => s.totalHeld > 0 && s.isBelow) : []),
    [filteredStats, shouldGroup]
  );
  const onTrackStats = useMemo(
    () => (shouldGroup ? filteredStats.filter((s) => s.totalHeld === 0 || !s.isBelow) : []),
    [filteredStats, shouldGroup]
  );
  const showSections = shouldGroup && belowTargetStats.length > 0 && onTrackStats.length > 0;

  // Position FAB safely above the 70px FloatingBottomNav
  const fabBottom = Math.max(insets.bottom, 16) + 70 + 16;

  const fabScale = useRef(new Animated.Value(1)).current;

  const onFabPressIn = () => {
    Animated.timing(fabScale, {
      toValue: 0.94,
      duration: 100,
      useNativeDriver: true,
    }).start();
  };

  const onFabPressOut = () => {
    Animated.spring(fabScale, {
      toValue: 1,
      damping: 14,
      stiffness: 240,
      useNativeDriver: true,
    }).start();
  };

  const renderSubjectCard = (item: (typeof filteredStats)[number]) => (
    <SubjectCard
      key={item.subject.id}
      stats={item}
      onPress={() =>
        router.push({
          pathname: '/modals/subject-editor',
          params: { subjectId: item.subject.id },
        })
      }
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {/* Search Bar with Apple liquid glass styling and subtle focus highlight */}
      <View
        style={[
          styles.searchBar,
          {
            borderRadius: 20,
            borderCurve: 'continuous',
            backgroundColor: colors.glassBg,
            borderColor: isSearchFocused
              ? colors.textSecondary
              : isDark
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(0, 0, 0, 0.06)',
            borderWidth: 1.5,
            shadowColor: colors.cardShadow,
          },
        ]}
        className="mx-4 my-2 px-4 py-2.5 flex-row items-center"
      >
        <View className="mr-2.5">
          <SearchIcon size={16} color={isSearchFocused ? colors.text : colors.textMuted} />
        </View>
        <TextInput
          placeholder="Search subjects or codes..."
          placeholderTextColor={colors.placeholderText}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFocus={() => setIsSearchFocused(true)}
          onBlur={() => setIsSearchFocused(false)}
          style={[styles.sfText, { color: colors.text }]}
          className="flex-1 text-[14px] font-medium p-0"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear search query"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={() => {
              Haptics.selectionAsync();
              setSearchQuery('');
            }}
            className="p-1"
          >
            <CloseIcon size={14} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Compact Count & Sort Row */}
      {filteredStats.length >= 2 && (
        <View className="flex-row items-center justify-between px-5 mt-1 mb-1">
          <Text
            style={[styles.sfText, { color: colors.textMuted }]}
            className="text-[12px] font-semibold"
          >
            {filteredStats.length} subjects
          </Text>
          <TouchableOpacity
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Sort subjects. Currently ${sortMode === 'lowest' ? 'Lowest percentage' : 'A to Z'}. Tap to switch.`}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => {
              Haptics.selectionAsync();
              setSortMode((prev) => (prev === 'lowest' ? 'az' : 'lowest'));
            }}
            style={{
              backgroundColor: colors.actionBg,
              borderRadius: 999,
              borderCurve: 'continuous',
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text
              style={[styles.sfText, { color: colors.textSecondary }]}
              className="text-[11.5px] font-semibold"
            >
              {sortMode === 'lowest' ? 'Sort: Lowest %' : 'Sort: A–Z'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Subjects Cards List */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: fabBottom + 64, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
      >
        {filteredStats.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                borderRadius: 28,
                borderCurve: 'continuous',
                backgroundColor: colors.card,
                shadowColor: colors.cardShadow,
              },
            ]}
            className="mx-4 my-8 p-8 items-center justify-center"
          >
            <View
              style={{
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.07)'
                  : 'rgba(0, 0, 0, 0.05)',
                borderRadius: 22,
                borderCurve: 'continuous',
              }}
              className="w-16 h-16 items-center justify-center mb-3"
            >
              <SubjectsIcon size={32} color={colors.textMuted} />
            </View>
            <Text
              style={[styles.sfText, { color: colors.text }]}
              className="text-base font-semibold mb-1"
            >
              No subjects found
            </Text>

            <Text
              style={[styles.sfText, { color: colors.textMuted }]}
              className="text-xs text-center"
            >
              {searchQuery
                ? 'Try a different search term.'
                : "Tap '+ Add subject' below to register your first course."}
            </Text>
          </View>
        ) : showSections ? (
          <>
            <View className="flex-row items-center px-5 mt-2 mb-1">
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: colors.statusDanger,
                  marginRight: 7,
                }}
              />
              <Text
                style={[styles.sfText, { color: colors.statusDanger, letterSpacing: 0.6 }]}
                className="text-[11px] font-bold uppercase"
              >
                Below Target · {belowTargetStats.length}
              </Text>
            </View>
            {belowTargetStats.map(renderSubjectCard)}

            <View className="flex-row items-center px-5 mt-4 mb-1">
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: colors.statusSafe,
                  marginRight: 7,
                }}
              />
              <Text
                style={[styles.sfText, { color: colors.statusSafe, letterSpacing: 0.6 }]}
                className="text-[11px] font-bold uppercase"
              >
                On Track · {onTrackStats.length}
              </Text>
            </View>
            {onTrackStats.map(renderSubjectCard)}
          </>
        ) : (
          filteredStats.map(renderSubjectCard)
        )}
      </ScrollView>

      {/* Floating Action Button: + Add Subject (with spring press feedback) */}
      <Animated.View
        style={{
          position: 'absolute',
          bottom: fabBottom,
          right: 20,
          transform: [{ scale: fabScale }],
        }}
      >
        <TouchableOpacity
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel="Add subject"
          onPressIn={onFabPressIn}
          onPressOut={onFabPressOut}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.push('/modals/subject-editor');
          }}
          style={[
            styles.fab,
            {
              borderRadius: 24,
              borderCurve: 'continuous',
            },
          ]}
          className="flex-row items-center px-5 py-3.5 bg-[#00BF63]"
        >
          <View className="mr-2">
            <BookPlusIcon size={18} color="#06210F" strokeWidth={2} />
          </View>
          <Text
            style={[
              styles.sfText,
              { letterSpacing: -0.2 },
            ]}
            className="text-[14px] font-bold text-[#06210F]"
          >
            Add subject
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  fab: {
    shadowColor: '#00BF63',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  emptyCard: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  sfText: {
    fontFamily: fontFamilyNames.semiBold,
  },
});
