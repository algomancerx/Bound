import React from 'react';
import { View } from 'react-native';
import { Tabs, usePathname } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FloatingBottomNav } from '../../src/components/FloatingBottomNav';
import { TopHeader } from '../../src/components/TopHeader';
import { useTheme } from '../../src/utils/theme';
import { useAttendanceStore } from '../../src/store/useAttendanceStore';

export default function TabsLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const hasOnboarded = useAttendanceStore((state) => state.settings.hasOnboarded);

  if (!hasOnboarded) {
    return <View style={{ flex: 1, backgroundColor: colors.canvas }} />;
  }

  const isSubjects = pathname.includes('subjects');
  const isStats = pathname.includes('stats');
  const isHome = !isSubjects && !isStats;

  const headerTitle = isHome ? 'Bound' : isSubjects ? 'Subjects' : 'Stats';
  const showLogo = isHome;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
      <TopHeader title={headerTitle} showLogo={showLogo} />
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={(props) => <FloatingBottomNav {...props} />}
          screenOptions={{
            headerShown: false,
            lazy: true,
            animation: 'none',
            sceneStyle: { backgroundColor: colors.canvas },
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
          <Tabs.Screen name="subjects" options={{ title: 'Subjects' }} />
          <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
        </Tabs>
      </View>
    </SafeAreaView>
  );
}