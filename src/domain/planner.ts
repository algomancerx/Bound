import type {
  Subject,
  ScheduleSlot,
  Session,
  Holiday,
  SubjectStats,
  PooledStats,
} from '../types/index.ts';
import {
  computeSubjectStats,
  computePooledStats,
  isSlotEffectiveOnDate,
  isSubjectActiveOnDate,
  getMondayOfDate,
  formatTime12h,
} from './attendance.ts';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export interface PlannedSkippedClass {
  date: string;
  subjectId: string;
  slotId: string;
  startTime: string;
  endTime: string;
}

export interface RecoveryClassSession {
  date: string;
  startTime: string;
  endTime: string;
  slotId: string;
}

export interface SubjectRecoveryPlan {
  mustAttend: number;
  classes: RecoveryClassSession[];
  projectedRecoveryDate: string | null;
  hitsEndDateBeforeRecovery: boolean;
  noUpcomingSlots: boolean;
  shortfallCount: number;
}

export type PlannerMode = 'skip' | 'attend';

export interface SubjectLeaveImpact {
  subject: Subject;
  before: SubjectStats;
  after: SubjectStats;
  skippedCount: number;
  skippedSessions: PlannedSkippedClass[];
  pctDelta: number;
  droppedBelowTarget: boolean;
  reachedTarget: boolean;
  recoveryPlan: SubjectRecoveryPlan | null;
}

export interface LeavePlanResult {
  mode: PlannerMode;
  startDate: string;
  endDate: string;
  totalDaysInRange: number;
  holidayDaysExcluded: number;
  totalSkippedClasses: number;
  totalSimulatedClasses: number;
  affectedSubjectsCount: number;
  beforePooled: PooledStats;
  afterPooled: PooledStats;
  pooledPctDelta: number;
  subjectImpacts: SubjectLeaveImpact[];
}

export interface PlanLeaveInput {
  mode?: PlannerMode;
  subjects: Subject[];
  scheduleSlots: ScheduleSlot[];
  sessions: Session[];
  holidays: Holiday[];
  globalTargetPct: number;
  startDate: string;
  endDate: string;
  maxRangeDays?: number;
  maxLookaheadDays?: number;
}

export interface UntilSafeResult {
  startDate: string;
  endDate: string;
  alreadySafe: boolean;
  reached: boolean;
  daysNeeded: number;
  classesNeeded: number;
}

/**
 * Adds a signed number of days to a YYYY-MM-DD date string using UTC calendar math.
 */
export function addDaysToDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Returns weekday index (0 = Sun, 1 = Mon ... 6 = Sat) for a YYYY-MM-DD date string.
 */
export function getWeekdayOfDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Enumerates inclusive dates from startDate to endDate (YYYY-MM-DD), capped by maxDays.
 */
export function enumerateDateRange(
  startDate: string,
  endDate: string,
  maxDays: number = 60
): string[] {
  if (!startDate || !endDate || endDate < startDate || maxDays <= 0) {
    return [];
  }
  const result: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate && result.length < maxDays) {
    result.push(cursor);
    cursor = addDaysToDate(cursor, 1);
  }
  return result;
}

/**
 * Returns quick date range presets relative to todayDate (YYYY-MM-DD).
 */
export function getLeavePresetDates(todayDate: string): {
  tomorrow: { startDate: string; endDate: string };
  thisWeekend: { startDate: string; endDate: string };
  nextWeek: { startDate: string; endDate: string };
} {
  const tomorrow = addDaysToDate(todayDate, 1);
  const weekday = getWeekdayOfDate(todayDate);

  let weekendStart: string;
  let weekendEnd: string;
  if (weekday === 6) {
    weekendStart = todayDate;
    weekendEnd = addDaysToDate(todayDate, 1);
  } else if (weekday === 0) {
    weekendStart = addDaysToDate(todayDate, 6);
    weekendEnd = addDaysToDate(todayDate, 7);
  } else {
    weekendStart = addDaysToDate(todayDate, 6 - weekday);
    weekendEnd = addDaysToDate(todayDate, 7 - weekday);
  }

  const nextMonday = addDaysToDate(getMondayOfDate(todayDate), 7);
  const nextFriday = addDaysToDate(nextMonday, 4);

  return {
    tomorrow: { startDate: tomorrow, endDate: tomorrow },
    thisWeekend: { startDate: weekendStart, endDate: weekendEnd },
    nextWeek: { startDate: nextMonday, endDate: nextFriday },
  };
}

/**
 * Formats a YYYY-MM-DD string as "Fri 21 Nov" or "Fri, Nov 21" (default).
 */
export function formatShortPlannerDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayName = SHORT_DAYS[dt.getUTCDay()] || '';
  const monthName = SHORT_MONTHS[dt.getUTCMonth()] || '';
  return `${dayName}, ${monthName} ${dt.getUTCDate()}`;
}

/**
 * Formats a date range as "Fri 21 – Mon 24" (or single day "Fri, Nov 21").
 */
export function formatPlannerDateRange(startDate: string, endDate: string): string {
  if (startDate === endDate) {
    return formatShortPlannerDate(startDate);
  }
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startDt = new Date(Date.UTC(sy, sm - 1, sd));
  const endDt = new Date(Date.UTC(ey, em - 1, ed));

  const startDay = SHORT_DAYS[startDt.getUTCDay()] || '';
  const endDay = SHORT_DAYS[endDt.getUTCDay()] || '';

  if (sm === em && sy === ey) {
    return `${startDay} ${sd} – ${endDay} ${ed}`;
  }
  const startMonth = SHORT_MONTHS[startDt.getUTCMonth()] || '';
  const endMonth = SHORT_MONTHS[endDt.getUTCMonth()] || '';
  return `${startDay} ${startMonth} ${sd} – ${endDay} ${endMonth} ${ed}`;
}

/**
 * Formats a recovery class slot as "Mon 11:00 AM" or "Mon 24 · 11:00 AM".
 */
export function formatRecoverySlotLabel(
  dateStr: string,
  startTime: string,
  includeDayNumber: boolean = false
): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayName = SHORT_DAYS[dt.getUTCDay()] || '';
  const timeLabel = formatTime12h(startTime) || startTime;
  if (includeDayNumber) {
    return `${dayName} ${d} · ${timeLabel}`;
  }
  return `${dayName} ${timeLabel}`;
}

/**
 * Finds the exact upcoming scheduled classes required to recover attendance after endDate.
 * Works cleanly when subject.endDate is null (open-ended lookahead capped at maxLookaheadDays)
 * and detects shortfall when subject.endDate is explicitly set and reached first.
 */
export function computeRecoverySchedule(
  subject: Subject,
  scheduleSlots: ScheduleSlot[],
  holidaysSet: Set<string>,
  afterDate: string,
  mustAttend: number,
  maxLookaheadDays: number = 180
): SubjectRecoveryPlan {
  if (mustAttend <= 0) {
    return {
      mustAttend: 0,
      classes: [],
      projectedRecoveryDate: null,
      hitsEndDateBeforeRecovery: false,
      noUpcomingSlots: false,
      shortfallCount: 0,
    };
  }

  // Impossible mathematical target (e.g. 100% target with prior absences)
  if (mustAttend >= 999) {
    return {
      mustAttend,
      classes: [],
      projectedRecoveryDate: null,
      hitsEndDateBeforeRecovery: false,
      noUpcomingSlots: false,
      shortfallCount: mustAttend,
    };
  }

  const subjectSlots = scheduleSlots.filter((sl) => sl.subjectId === subject.id);
  const collected: RecoveryClassSession[] = [];
  let hitsEndDateBeforeRecovery = false;

  for (let offset = 1; offset <= maxLookaheadDays; offset++) {
    const dateStr = addDaysToDate(afterDate, offset);

    if (subject.endDate && dateStr > subject.endDate) {
      if (collected.length < mustAttend) {
        hitsEndDateBeforeRecovery = true;
      }
      break;
    }

    if (holidaysSet.has(dateStr)) continue;
    if (!isSubjectActiveOnDate(subject, dateStr)) continue;

    const weekday = getWeekdayOfDate(dateStr);
    const daySlots = subjectSlots
      .filter((sl) => sl.weekday === weekday && isSlotEffectiveOnDate(sl, dateStr))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    for (const sl of daySlots) {
      collected.push({
        date: dateStr,
        startTime: sl.startTime,
        endTime: sl.endTime,
        slotId: sl.id,
      });
      if (collected.length >= mustAttend) {
        break;
      }
    }

    if (collected.length >= mustAttend) {
      break;
    }
  }

  const reachedTarget = collected.length >= mustAttend;
  const shortfallCount = reachedTarget ? 0 : mustAttend - collected.length;
  const projectedRecoveryDate = reachedTarget
    ? collected[collected.length - 1].date
    : null;

  return {
    mustAttend,
    classes: collected,
    projectedRecoveryDate,
    hitsEndDateBeforeRecovery,
    noUpcomingSlots: collected.length === 0 && !hitsEndDateBeforeRecovery,
    shortfallCount,
  };
}

/**
 * Pure attendance planner simulation: applies synthetic absences ('skip') or attendances ('attend')
 * across a date range using active schedule slots and holidays without touching the database.
 */
export function planLeaveImpact(input: PlanLeaveInput): LeavePlanResult {
  const {
    mode = 'skip',
    subjects,
    scheduleSlots,
    sessions,
    holidays,
    globalTargetPct,
    startDate,
    endDate,
    maxRangeDays = 185,
    maxLookaheadDays = 180,
  } = input;

  const activeSubjects = subjects.filter((s) => !s.archivedAt);
  const holidaysSet = new Set(holidays.map((h) => h.date));
  const dates = enumerateDateRange(startDate, endDate, maxRangeDays);
  const simulatedStatus = mode === 'attend' ? ('present' as const) : ('absent' as const);

  // Baseline stats before simulated range
  const beforeStatsMap = new Map<string, SubjectStats>();
  const beforeStatsList: SubjectStats[] = [];
  for (const subject of activeSubjects) {
    const stats = computeSubjectStats(subject, sessions, holidaysSet, globalTargetPct);
    beforeStatsMap.set(subject.id, stats);
    beforeStatsList.push(stats);
  }
  const beforePooled = computePooledStats(beforeStatsList, globalTargetPct);

  // Index existing slot-backed sessions to prevent double counting
  const existingBySlotKey = new Map<string, Session>();
  for (const ses of sessions) {
    if (ses.slotId) {
      existingBySlotKey.set(`${ses.subjectId}::${ses.date}::${ses.slotId}`, ses);
    }
  }

  const overriddenSessionIds = new Set<string>();
  const syntheticSessions: Session[] = [];
  const simulatedBySubject = new Map<string, PlannedSkippedClass[]>();
  let holidayDaysExcluded = 0;

  for (const dateStr of dates) {
    if (holidaysSet.has(dateStr)) {
      holidayDaysExcluded++;
      continue;
    }

    const weekday = getWeekdayOfDate(dateStr);

    for (const subject of activeSubjects) {
      if (!isSubjectActiveOnDate(subject, dateStr)) continue;

      const matchingSlots = scheduleSlots
        .filter(
          (sl) =>
            sl.subjectId === subject.id &&
            sl.weekday === weekday &&
            isSlotEffectiveOnDate(sl, dateStr)
        )
        .sort((a, b) => a.startTime.localeCompare(b.startTime));

      for (const slot of matchingSlots) {
        const key = `${subject.id}::${dateStr}::${slot.id}`;
        const existing = existingBySlotKey.get(key);

        // Respect already-marked sessions ('present' | 'absent' | 'cancelled')
        if (existing && existing.status !== null) {
          continue;
        }

        if (existing && existing.status === null) {
          overriddenSessionIds.add(existing.id);
        } else {
          syntheticSessions.push({
            id: `sim-${mode}-${subject.id}-${dateStr}-${slot.id}`,
            subjectId: subject.id,
            slotId: slot.id,
            date: dateStr,
            startTime: slot.startTime,
            endTime: slot.endTime,
            status: simulatedStatus,
            markedAt: null,
          });
        }

        const list = simulatedBySubject.get(subject.id) || [];
        list.push({
          date: dateStr,
          subjectId: subject.id,
          slotId: slot.id,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
        simulatedBySubject.set(subject.id, list);
      }
    }
  }

  const simulatedAllSessions: Session[] = sessions
    .map((s) =>
      overriddenSessionIds.has(s.id) ? { ...s, status: simulatedStatus } : s
    )
    .concat(syntheticSessions);

  const afterStatsList: SubjectStats[] = [];
  const impacts: SubjectLeaveImpact[] = [];
  let totalSimulatedClasses = 0;
  let affectedSubjectsCount = 0;

  for (const subject of activeSubjects) {
    const before = beforeStatsMap.get(subject.id)!;
    const after = computeSubjectStats(
      subject,
      simulatedAllSessions,
      holidaysSet,
      globalTargetPct
    );
    afterStatsList.push(after);

    const simulatedSessions = simulatedBySubject.get(subject.id) || [];
    const simulatedCount = simulatedSessions.length;
    if (simulatedCount > 0) {
      totalSimulatedClasses += simulatedCount;
      affectedSubjectsCount++;
    }

    const pctDelta =
      before.totalHeld === 0 && after.totalHeld === 0
        ? 0
        : Math.round((after.percentage - before.percentage) * 10) / 10;

    const droppedBelowTarget = !before.isBelow && after.isBelow;
    const reachedTarget = before.isBelow && !after.isBelow;

    const recoveryPlan = after.isBelow
      ? computeRecoverySchedule(
          subject,
          scheduleSlots,
          holidaysSet,
          endDate,
          after.mustAttend,
          maxLookaheadDays
        )
      : null;

    impacts.push({
      subject,
      before,
      after,
      skippedCount: simulatedCount,
      skippedSessions: simulatedSessions,
      pctDelta,
      droppedBelowTarget,
      reachedTarget,
      recoveryPlan,
    });
  }

  // Sort worst-first: active below/lowest % first, tie-break by urgency & count,
  // zero-held subjects at the bottom.
  impacts.sort((a, b) => {
    if (a.after.totalHeld === 0 && b.after.totalHeld > 0) return 1;
    if (a.after.totalHeld > 0 && b.after.totalHeld === 0) return -1;
    if (a.after.totalHeld === 0 && b.after.totalHeld === 0) {
      return a.subject.name.localeCompare(b.subject.name);
    }
    if (a.after.isBelow !== b.after.isBelow) {
      return a.after.isBelow ? -1 : 1;
    }
    if (a.after.percentage !== b.after.percentage) {
      return a.after.percentage - b.after.percentage;
    }
    if (a.droppedBelowTarget !== b.droppedBelowTarget) {
      return a.droppedBelowTarget ? -1 : 1;
    }
    if (a.reachedTarget !== b.reachedTarget) {
      return a.reachedTarget ? -1 : 1;
    }
    if (a.skippedCount !== b.skippedCount) {
      return b.skippedCount - a.skippedCount;
    }
    return a.subject.name.localeCompare(b.subject.name);
  });

  const afterPooled = computePooledStats(afterStatsList, globalTargetPct);
  const pooledPctDelta =
    beforePooled.totalHeld === 0 && afterPooled.totalHeld === 0
      ? 0
      : Math.round((afterPooled.pooledPercentage - beforePooled.pooledPercentage) * 10) / 10;

  return {
    mode,
    startDate,
    endDate,
    totalDaysInRange: dates.length,
    holidayDaysExcluded,
    totalSkippedClasses: totalSimulatedClasses,
    totalSimulatedClasses,
    affectedSubjectsCount,
    beforePooled,
    afterPooled,
    pooledPctDelta,
    subjectImpacts: impacts,
  };
}

/**
 * Walks forward day-by-day from startDate simulating full attendance until all
 * recoverable below-target subjects (or focusSubjectId if specified and below target)
 * reach their target percentage.
 */
export function findDateUntilSafe(input: {
  subjects: Subject[];
  scheduleSlots: ScheduleSlot[];
  sessions: Session[];
  holidays: Holiday[];
  globalTargetPct: number;
  startDate: string;
  focusSubjectId?: string;
  maxLookaheadDays?: number;
}): UntilSafeResult {
  const {
    subjects,
    scheduleSlots,
    sessions,
    holidays,
    globalTargetPct,
    startDate,
    focusSubjectId,
    maxLookaheadDays = 180,
  } = input;

  const activeSubjects = subjects.filter((s) => !s.archivedAt);
  const holidaysSet = new Set(holidays.map((h) => h.date));

  const baselineMap = new Map<string, SubjectStats>();
  for (const sub of activeSubjects) {
    baselineMap.set(sub.id, computeSubjectStats(sub, sessions, holidaysSet, globalTargetPct));
  }

  const belowSubjects = activeSubjects.filter((s) => {
    const st = baselineMap.get(s.id)!;
    if (!st.isBelow) return false;
    // Skip impossible 100% targets with existing absences
    if (st.effectiveTarget >= 100 && st.absent > 0) return false;
    return true;
  });

  // If a focused subject is specified and below target, target it; otherwise target all below subjects
  const focusedBelow =
    focusSubjectId && belowSubjects.some((s) => s.id === focusSubjectId)
      ? belowSubjects.filter((s) => s.id === focusSubjectId)
      : belowSubjects;

  // Filter to subjects that actually have at least one active weekly slot
  const recoverableTargets = focusedBelow.filter((sub) =>
    scheduleSlots.some((sl) => sl.subjectId === sub.id)
  );

  if (recoverableTargets.length === 0) {
    return {
      startDate,
      endDate: startDate,
      alreadySafe: belowSubjects.length === 0,
      reached: belowSubjects.length === 0,
      daysNeeded: 0,
      classesNeeded: 0,
    };
  }

  const existingBySlotKey = new Map<string, Session>();
  for (const ses of sessions) {
    if (ses.slotId) {
      existingBySlotKey.set(`${ses.subjectId}::${ses.date}::${ses.slotId}`, ses);
    }
  }

  const extraPresent = new Map<string, number>();
  for (const sub of activeSubjects) {
    extraPresent.set(sub.id, 0);
  }

  let classesNeeded = 0;

  for (let offset = 0; offset <= maxLookaheadDays; offset++) {
    const dateStr = addDaysToDate(startDate, offset);

    if (!holidaysSet.has(dateStr)) {
      const weekday = getWeekdayOfDate(dateStr);

      for (const subject of activeSubjects) {
        if (!isSubjectActiveOnDate(subject, dateStr)) continue;

        const matchingSlots = scheduleSlots.filter(
          (sl) =>
            sl.subjectId === subject.id &&
            sl.weekday === weekday &&
            isSlotEffectiveOnDate(sl, dateStr)
        );

        for (const slot of matchingSlots) {
          const key = `${subject.id}::${dateStr}::${slot.id}`;
          const existing = existingBySlotKey.get(key);
          if (existing && existing.status !== null) continue;

          extraPresent.set(subject.id, (extraPresent.get(subject.id) || 0) + 1);
          classesNeeded++;
        }
      }
    }

    const allRecovered = recoverableTargets.every((sub) => {
      const base = baselineMap.get(sub.id)!;
      const added = extraPresent.get(sub.id) || 0;
      const attended = base.attended + added;
      const totalHeld = base.totalHeld + added;
      if (totalHeld === 0) return false;
      const roundedPct = Math.round(((attended / totalHeld) * 100) * 10) / 10;
      return roundedPct >= base.effectiveTarget;
    });

    if (allRecovered) {
      return {
        startDate,
        endDate: dateStr,
        alreadySafe: false,
        reached: true,
        daysNeeded: offset + 1,
        classesNeeded,
      };
    }
  }

  return {
    startDate,
    endDate: addDaysToDate(startDate, maxLookaheadDays),
    alreadySafe: false,
    reached: false,
    daysNeeded: maxLookaheadDays + 1,
    classesNeeded,
  };
}
