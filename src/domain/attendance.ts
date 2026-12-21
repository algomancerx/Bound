import type { Subject, ScheduleSlot, Session, SubjectStats, PooledStats } from '../types/index.ts';

/**
 * Calculates attendance statistics for a single subject.
 */
export function computeSubjectStats(
  subject: Subject,
  sessions: Session[],
  holidaysSet: Set<string>,
  globalTarget: number
): SubjectStats {
  const effectiveTarget = subject.targetPct ?? globalTarget;

  let presentCount = 0;
  let absentCount = 0;

  for (let i = 0; i < sessions.length; i++) {
    const s = sessions[i];
    if (s.subjectId !== subject.id || holidaysSet.has(s.date)) continue;
    if (s.status === 'present') {
      presentCount++;
    } else if (s.status === 'absent') {
      absentCount++;
    }
    // 'cancelled' and null are intentionally ignored in held counts
  }

  const attended = Math.max(0, (Number(subject.baselinePresent) || 0) + presentCount);
  const absent = Math.max(0, (Number(subject.baselineAbsent) || 0) + absentCount);
  const totalHeld = attended + absent;

  if (totalHeld === 0) {
    return {
      subject,
      attended: 0,
      absent: 0,
      totalHeld: 0,
      percentage: 0,
      effectiveTarget,
      isSafe: false,
      isClose: false,
      isBelow: false,
      canMiss: 0,
      mustAttend: 0,
      statusLabel: 'No classes yet',
    };
  }

  const percentage = (attended / totalHeld) * 100;
  const roundedPct = Math.round(percentage * 10) / 10;

  const targetFraction = effectiveTarget / 100;
  let canMiss = 0;
  let mustAttend = 0;
  let statusLabel = 'Can miss 0';

  if (roundedPct >= effectiveTarget) {
    if (targetFraction <= 0) {
      canMiss = 999;
    } else {
      canMiss = Math.max(0, Math.floor(attended / targetFraction) - totalHeld);
    }
    if (totalHeld === 1 && attended === 1) {
      statusLabel = '100% Streak';
    } else {
      statusLabel = canMiss > 0 ? `Can miss ${canMiss}` : 'Can miss 0';
    }
  } else {
    if (targetFraction >= 1) {
      mustAttend = 999;
      statusLabel = 'Cannot reach 100%';
    } else {
      const needed = (targetFraction * totalHeld - attended) / (1 - targetFraction);
      mustAttend = Math.max(1, Math.ceil(needed));
      statusLabel = `Attend next ${mustAttend}`;
    }
  }

  const isBelow = roundedPct < effectiveTarget;
  const isClose = roundedPct >= effectiveTarget && roundedPct < effectiveTarget + 3;
  const isSafe = roundedPct >= effectiveTarget + 3;

  return {
    subject,
    attended,
    absent,
    totalHeld,
    percentage: roundedPct,
    effectiveTarget,
    isSafe,
    isClose,
    isBelow,
    canMiss,
    mustAttend,
    statusLabel,
  };
}

/**
 * Calculates pooled attendance across all active subjects.
 */
export function computePooledStats(
  subjectStatsList: SubjectStats[],
  globalTarget: number
): PooledStats {
  let totalAttended = 0;
  let totalAbsent = 0;
  let subjectsBelowTarget = 0;

  for (const stats of subjectStatsList) {
    if (!stats.subject.archivedAt) {
      totalAttended += stats.attended;
      totalAbsent += stats.absent;
      if (stats.isBelow) {
        subjectsBelowTarget++;
      }
    }
  }

  const totalHeld = totalAttended + totalAbsent;
  const rawPercentage = totalHeld === 0 ? 0 : (totalAttended / totalHeld) * 100;
  const pooledPercentage = Math.round(rawPercentage * 10) / 10;

  let statusTier: 'safe' | 'warning' | 'danger' | 'neutral' = 'safe';
  if (totalHeld === 0) {
    statusTier = 'neutral';
  } else if (pooledPercentage < globalTarget) {
    statusTier = 'danger';
  } else if (pooledPercentage < globalTarget + 3) {
    statusTier = 'warning';
  }

  return {
    totalAttended,
    totalAbsent,
    totalHeld,
    pooledPercentage,
    globalTarget,
    subjectsBelowTarget,
    statusTier,
  };
}

/**
 * Checks if a slot was effective on a given date.
 */
export function isSlotEffectiveOnDate(slot: ScheduleSlot, dateStr: string): boolean {
  if (slot.effectiveFrom > dateStr) return false;
  if (slot.effectiveTo && slot.effectiveTo < dateStr) return false;
  return true;
}

/**
 * Checks if a subject was active on a given date.
 */
export function isSubjectActiveOnDate(subject: Subject, dateStr: string): boolean {
  if (subject.startDate > dateStr) return false;
  if (subject.endDate && subject.endDate < dateStr) return false;
  if (subject.archivedAt && subject.archivedAt.slice(0, 10) <= dateStr) return false;
  return true;
}

export interface ScheduleSlotInput {
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface ScheduleSlotDiff {
  keptSlots: ScheduleSlot[];
  retiredSlots: ScheduleSlot[];
  addedSlots: ScheduleSlotInput[];
}

/**
 * Matches active schedule slots against updated inputs 1-to-1 by (weekday, startTime, endTime)
 * so unchanged slots preserve their existing IDs instead of being retired and recreated.
 */
export function diffScheduleSlots(
  activeExistingSlots: ScheduleSlot[],
  incomingSlots: ScheduleSlotInput[]
): ScheduleSlotDiff {
  const remainingIncoming = [...incomingSlots];
  const keptSlots: ScheduleSlot[] = [];
  const retiredSlots: ScheduleSlot[] = [];

  for (const existing of activeExistingSlots) {
    const matchIdx = remainingIncoming.findIndex(
      (inc) =>
        inc.weekday === existing.weekday &&
        inc.startTime === existing.startTime &&
        inc.endTime === existing.endTime
    );
    if (matchIdx !== -1) {
      keptSlots.push(existing);
      remainingIncoming.splice(matchIdx, 1);
    } else {
      retiredSlots.push(existing);
    }
  }

  return {
    keptSlots,
    retiredSlots,
    addedSlots: remainingIncoming,
  };
}

/**
 * Excludes unmarked session placeholders whose schedule slot is no longer active on dateStr,
 * while preserving extra classes (slotId === null) and all already-logged sessions.
 */
export function filterVisibleSessionsForDate(
  daySessions: Session[],
  activeSlotIdsForDay: Set<string>,
  activeSubjectIds?: Set<string>
): Session[] {
  return daySessions.filter((s) => {
    if (activeSubjectIds && !activeSubjectIds.has(s.subjectId)) {
      return s.status !== null;
    }
    if (s.slotId !== null && s.status === null && !activeSlotIdsForDay.has(s.slotId)) {
      return false;
    }
    return true;
  });
}

/**
 * Detects time overlaps between two time ranges (HH:mm)
 */
export function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  return startA < endB && endA > startB;
}

/**
 * Simple deterministic UUID v4 generator for React Native / offline
 */
export function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
export const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const TWO_DIGITS: string[] = Array.from({ length: 100 }, (_, i) =>
  i < 10 ? `0${i}` : `${i}`
);

/**
 * Converts a YYYY-MM-DD date string to days since 1970-01-01 using Howard Hinnant's civil-date algorithm.
 */
export function dateStringToEpochDays(dateStr: string): number {
  let y: number;
  let m: number;
  let d: number;
  if (dateStr.length === 10 && dateStr.charCodeAt(4) === 45 && dateStr.charCodeAt(7) === 45) {
    y =
      (dateStr.charCodeAt(0) - 48) * 1000 +
      (dateStr.charCodeAt(1) - 48) * 100 +
      (dateStr.charCodeAt(2) - 48) * 10 +
      (dateStr.charCodeAt(3) - 48);
    m = (dateStr.charCodeAt(5) - 48) * 10 + (dateStr.charCodeAt(6) - 48);
    d = (dateStr.charCodeAt(8) - 48) * 10 + (dateStr.charCodeAt(9) - 48);
  } else {
    const parts = dateStr.split('-').map(Number);
    y = parts[0];
    m = parts[1];
    d = parts[2];
  }
  const yr = y - (m <= 2 ? 1 : 0);
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/**
 * Converts epoch days since 1970-01-01 back to [year, month (1-12), day (1-31)].
 */
export function epochDaysToCivil(z: number): [number, number, number] {
  const zz = z + 719468;
  const era = Math.floor(zz / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return [y + (m <= 2 ? 1 : 0), m, d];
}

/**
 * Formats epoch days since 1970-01-01 as YYYY-MM-DD without Date allocation.
 */
export function epochDaysToDateString(z: number): string {
  const [y, m, d] = epochDaysToCivil(z);
  return `${y}-${TWO_DIGITS[m] ?? String(m).padStart(2, '0')}-${TWO_DIGITS[d] ?? String(d).padStart(2, '0')}`;
}

/**
 * Returns weekday index (0 = Sun, 1 = Mon ... 6 = Sat) from epoch days since 1970-01-01.
 */
export function weekdayFromEpochDays(z: number): number {
  return ((z + 4) % 7 + 7) % 7;
}

/**
 * Returns Monday (YYYY-MM-DD) of the week containing dateStr (ISO-8601 Monday-start)
 */
export function getMondayOfDate(dateStr: string): string {
  const z = dateStringToEpochDays(dateStr);
  const day = weekdayFromEpochDays(z); // 0=Sun, 1=Mon, ..., 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  return epochDaysToDateString(z + diff);
}

/**
 * Returns array of 7 consecutive dates (YYYY-MM-DD) from Monday to Sunday
 */
export function getWeekDates(mondayStr: string): string[] {
  const z0 = dateStringToEpochDays(mondayStr);
  const dates: string[] = new Array(7);
  for (let i = 0; i < 7; i++) {
    dates[i] = epochDaysToDateString(z0 + i);
  }
  return dates;
}

/**
 * Formats a Monday-to-Sunday date range compactly:
 * - Same month & reference year: "Dec 23 – 29"
 * - Same month & different year: "Jan 4 – 10, 2027"
 * - Cross-month & reference year: "Dec 28 – Jan 3"
 * - Cross-year: "Dec 28 '26 – Jan 3 '27"
 */
export function formatWeekRangeLabel(
  startStr: string,
  endStr: string,
  referenceDateStr?: string
): string {
  const [sy, sm, sd] = epochDaysToCivil(dateStringToEpochDays(startStr));
  const [ey, em, ed] = epochDaysToCivil(dateStringToEpochDays(endStr));
  const refYear = referenceDateStr
    ? epochDaysToCivil(dateStringToEpochDays(referenceDateStr))[0]
    : sy;
  if (sy === ey && sm === em) {
    return sy === refYear
      ? `${SHORT_MONTHS[sm - 1]} ${sd} – ${ed}`
      : `${SHORT_MONTHS[sm - 1]} ${sd} – ${ed}, ${sy}`;
  }
  if (sy === ey) {
    return sy === refYear
      ? `${SHORT_MONTHS[sm - 1]} ${sd} – ${SHORT_MONTHS[em - 1]} ${ed}`
      : `${SHORT_MONTHS[sm - 1]} ${sd} – ${SHORT_MONTHS[em - 1]} ${ed}, ${sy}`;
  }
  const sShortYear = `'${String(sy).slice(-2)}`;
  const eShortYear = `'${String(ey).slice(-2)}`;
  return `${SHORT_MONTHS[sm - 1]} ${sd} ${sShortYear} – ${SHORT_MONTHS[em - 1]} ${ed} ${eShortYear}`;
}

/**
 * Formats YYYY-MM-DD as "Tue, Nov 3, 2026"
 */
export function formatCardDate(dateStr: string): string {
  const z = dateStringToEpochDays(dateStr);
  const [y, m, d] = epochDaysToCivil(z);
  const wd = weekdayFromEpochDays(z);
  return `${SHORT_DAYS[wd]}, ${SHORT_MONTHS[m - 1]} ${d}, ${y}`;
}

/**
 * Returns today's date in local time formatted as YYYY-MM-DD
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a 24-hour time string ("HH:mm") into 12-hour format with AM/PM (e.g. "14:00" -> "2:00 PM", "09:30" -> "9:30 AM").
 */
export function formatTime12h(timeStr?: string | null): string {
  if (!timeStr || typeof timeStr !== 'string') return '';
  const trimmed = timeStr.trim();
  const parts = trimmed.split(':');
  if (parts.length < 2) return trimmed;

  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return trimmed;

  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const minuteStr = String(m).padStart(2, '0');

  return `${hour12}:${minuteStr} ${period}`;
}

/**
 * Formats a start and end time range in 12-hour format (e.g. "1:00 PM - 2:00 PM" or "1:00 PM – 2:00 PM").
 */
export function formatTimeRange12h(
  startTime?: string | null,
  endTime?: string | null,
  separator: string = ' - '
): string {
  if (!startTime && !endTime) return '';
  if (!endTime) return formatTime12h(startTime);
  if (!startTime) return formatTime12h(endTime);
  return `${formatTime12h(startTime)}${separator}${formatTime12h(endTime)}`;
}

