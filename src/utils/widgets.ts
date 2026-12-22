import {
  updateWidgetSnapshot as nativeUpdateSnapshot,
  setWidgetProStatus as nativeSetProStatus,
  getWidgetProStatus as nativeGetProStatus,
  requestWidgetUpdate as nativeRequestUpdate,
  pinSubjectWidget as nativePinSubjectWidget,
  consumePendingWidgetActions as nativeConsumePendingWidgetActions,
} from '../../modules/bound-widgets/index.ts';
import type {
  BoundWidgetSnapshot,
  BoundWidgetSessionItem,
  BoundWidgetSubjectItem,
  BoundWidgetDaySnapshot,
  PendingWidgetAction,
} from '../../modules/bound-widgets/index.ts';
import type { Subject, Session, Holiday, Settings, SubjectStats } from '../types/index.ts';
import {
  computeSubjectStats,
  computePooledStats,
  getTodayDateString,
  formatTime12h,
} from '../domain/attendance.ts';
import { detectSubjectCategory } from '../domain/subjectCategory.ts';

/**
 * Builds a pre-computed snapshot payload from Bound's relational state for Android Glance widgets.
 */
export function buildWidgetSnapshot(
  subjects: Subject[],
  sessions: Session[],
  holidays: Holiday[],
  settings: Settings,
  isProUser: boolean = true
): BoundWidgetSnapshot {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const holidaysSet = new Set(holidays.map((h) => h.date));
  const todayHoliday = holidays.find((h) => h.date === todayStr);

  const subjectStatsMap = new Map<string, SubjectStats>();
  const subjectCategoryMap = new Map<string, string>();
  const subjectMap = new Map<string, Subject>();
  const subjectItems: BoundWidgetSubjectItem[] = [];

  for (let i = 0; i < subjects.length; i++) {
    const sub = subjects[i];
    if (sub.archivedAt) continue;
    subjectMap.set(sub.id, sub);
    const stats = computeSubjectStats(sub, sessions, holidaysSet, settings.globalTargetPct);
    subjectStatsMap.set(sub.id, stats);
    const categoryKey = detectSubjectCategory(sub.name, sub.code).key;
    subjectCategoryMap.set(sub.id, categoryKey);

    let tier: BoundWidgetSubjectItem['tier'] = 'safe';
    if (stats.totalHeld === 0) {
      tier = 'neutral';
    } else if (stats.isBelow) {
      tier = 'danger';
    } else if (stats.isClose) {
      tier = 'warning';
    }

    subjectItems.push({
      subjectId: sub.id,
      subjectName: sub.name,
      subjectCode: sub.code || sub.name,
      subjectColor: sub.color || '#3DDC84',
      subjectCategory: categoryKey,
      attended: stats.attended,
      absent: stats.absent,
      totalHeld: stats.totalHeld,
      percentage: stats.percentage,
      effectiveTarget: stats.effectiveTarget,
      tier,
      statusLabel: stats.statusLabel,
    });
  }

  const pooled = computePooledStats(
    Array.from(subjectStatsMap.values()),
    settings.globalTargetPct
  );

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const buildDayItems = (targetDate: Date): {
    dateStr: string;
    formattedDate: string;
    isHoliday: boolean;
    holidayLabel: string | null;
    sessionItems: BoundWidgetSessionItem[];
    unmarkedCount: number;
  } => {
    const dateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(targetDate.getDate()).padStart(2, '0')}`;
    const holidayForDay = holidays.find((h) => h.date === dateStr);
    const daySessions = sessions
      .filter((s) => s.date === dateStr)
      .sort((a, b) => {
        const aMarked = a.status !== null ? 1 : 0;
        const bMarked = b.status !== null ? 1 : 0;
        if (aMarked !== bMarked) return aMarked - bMarked;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });

    let dayUnmarked = 0;
    const items: BoundWidgetSessionItem[] = [];
    for (let i = 0; i < daySessions.length; i++) {
      const session = daySessions[i];
      if (session.status === null) dayUnmarked++;
      const sub = subjectMap.get(session.subjectId);
      if (!sub) continue;

      const stats = subjectStatsMap.get(session.subjectId);
      const pct = stats?.percentage ?? 0;
      const categoryKey = subjectCategoryMap.get(session.subjectId) || 'general';

      let statusColor = '#3DDC84'; // Safe
      if (stats?.isBelow) {
        statusColor = '#FF6B72'; // Danger
      } else if (stats?.isClose) {
        statusColor = '#FFB020'; // Warning
      }

      items.push({
        sessionId: session.id,
        subjectId: session.subjectId,
        subjectName: sub.name,
        subjectCode: sub.code || sub.name,
        subjectColor: sub.color || '#3DDC84',
        subjectCategory: categoryKey,
        startTime: formatTime12h(session.startTime),
        endTime: formatTime12h(session.endTime),
        status: session.status,
        percentage: pct,
        statusColor,
        statusLabel: stats?.statusLabel || 'Can miss 0',
      });
    }

    return {
      dateStr,
      formattedDate: `${dayNames[targetDate.getDay()]}, ${monthNames[targetDate.getMonth()]} ${targetDate.getDate()}`,
      isHoliday: Boolean(holidayForDay),
      holidayLabel: holidayForDay?.label || null,
      sessionItems: items,
      unmarkedCount: dayUnmarked,
    };
  };

  // Precompute 7-day rolling schedule (today + next 6 days) so the widget rolls over at midnight without opening the app
  const rollingDays: Record<string, BoundWidgetDaySnapshot> = {};
  const todayBundle = buildDayItems(now);
  rollingDays[todayBundle.dateStr] = {
    formattedDate: todayBundle.formattedDate,
    isHoliday: todayBundle.isHoliday,
    holidayLabel: todayBundle.holidayLabel,
    sessions: todayBundle.sessionItems,
  };
  for (let offset = 1; offset < 7; offset++) {
    const nextDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const dayBundle = buildDayItems(nextDate);
    rollingDays[dayBundle.dateStr] = {
      formattedDate: dayBundle.formattedDate,
      isHoliday: dayBundle.isHoliday,
      holidayLabel: dayBundle.holidayLabel,
      sessions: dayBundle.sessionItems,
    };
  }

  return {
    isPro: isProUser,
    date: todayBundle.dateStr,
    formattedDate: todayBundle.formattedDate,
    unmarkedCount: todayBundle.unmarkedCount,
    totalSessions: todayBundle.sessionItems.length,
    isHoliday: todayBundle.isHoliday,
    holidayLabel: todayBundle.holidayLabel,
    overallPercentage: pooled.pooledPercentage,
    overallStatus:
      pooled.statusTier === 'danger'
        ? 'below'
        : pooled.statusTier === 'warning'
        ? 'close'
        : 'safe',
    targetPercentage: settings.globalTargetPct,
    sessions: todayBundle.sessionItems,
    subjects: subjectItems,
    days: rollingDays,
  };
}

/**
 * Synchronizes Bound's relational attendance state to the native Android Glance widgets.
 */
export function syncWidgetSnapshot(
  subjects: Subject[],
  sessions: Session[],
  holidays: Holiday[],
  settings: Settings,
  isProUser: boolean = true
): boolean {
  try {
    const snapshot = buildWidgetSnapshot(subjects, sessions, holidays, settings, isProUser);
    return nativeUpdateSnapshot(snapshot);
  } catch (err) {
    console.warn('[Widgets] Failed to sync snapshot:', err);
    return false;
  }
}

export {
  nativeUpdateSnapshot as updateWidgetSnapshot,
  nativeSetProStatus as setWidgetProStatus,
  nativeGetProStatus as getWidgetProStatus,
  nativeRequestUpdate as requestWidgetUpdate,
  nativePinSubjectWidget as pinSubjectWidget,
  nativeConsumePendingWidgetActions as consumePendingWidgetActions,
};
export type { PendingWidgetAction };