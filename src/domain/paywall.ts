import type { Subject, Session } from '../types/index.ts';
import { computeSubjectStats } from './attendance.ts';

export type PlanId = 'yearly' | 'semester';

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  situationLabel: string;
  price: string;
  priceNumber: number;
  originalPrice?: string;
  periodSuffix: string;
  durationLabel: string;
  durationMonths: number;
  monthlyNumber: number;
  monthlyPriceLabel: string;
  weeklyEquivalent: string;
  badge?: string;
  trialDays: number;
  ctaLabel: string;
}

export const PLANS: Record<PlanId, SubscriptionPlan> = {
  yearly: {
    id: 'yearly',
    name: 'Full Year',
    situationLabel: '2 Semesters',
    price: '₹149',
    priceNumber: 149,
    originalPrice: '₹198',
    periodSuffix: '/yr',
    durationLabel: '12 months',
    durationMonths: 12,
    monthlyNumber: Math.round(149 / 12),
    monthlyPriceLabel: '₹12',
    weeklyEquivalent: '~₹2.9/wk',
    badge: 'Save 25%',
    trialDays: 7,
    ctaLabel: 'Start 7-day free trial',
  },
  semester: {
    id: 'semester',
    name: 'This Semester',
    situationLabel: '6 Months',
    price: '₹99',
    priceNumber: 99,
    periodSuffix: '/6 mo',
    durationLabel: '6 months',
    durationMonths: 6,
    monthlyNumber: Math.round(99 / 6),
    monthlyPriceLabel: '₹17',
    weeklyEquivalent: '~₹3.8/wk',
    trialDays: 0,
    ctaLabel: 'Continue · ₹99',
  },
};

/**
 * Anchored order: higher-value Full Year plan sits on top (pre-selected),
 * followed by This Semester so the per-month difference reads instantly.
 */
export const ORDERED_PLANS: readonly SubscriptionPlan[] = [
  PLANS.yearly,
  PLANS.semester,
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function formatShortDate(date: Date): string {
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function formatFullDate(date: Date): string {
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export interface TrialDateSchedule {
  today: Date;
  reminderDate: Date;
  chargeDate: Date;
  reminderDayNumber: number;
  reminderShort: string;
  chargeDateShort: string;
  chargeDateFull: string;
}

/**
 * Computes exact calendar dates for the 3-step free trial timeline.
 * Sets reminder time to 10:00 AM local so students aren't woken up overnight.
 */
export function getTrialDates(
  now: Date = new Date(),
  trialDays: number = 7,
  reminderDaysBefore: number = 2
): TrialDateSchedule {
  const safeTrialDays = Math.max(1, Math.round(trialDays));
  const safeReminderBefore = Math.min(safeTrialDays - 1, Math.max(1, Math.round(reminderDaysBefore)));
  const reminderDayNumber = safeTrialDays - safeReminderBefore;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0, 0);

  const reminderDate = new Date(today);
  reminderDate.setDate(reminderDate.getDate() + reminderDayNumber);

  const chargeDate = new Date(today);
  chargeDate.setDate(chargeDate.getDate() + safeTrialDays);

  return {
    today,
    reminderDate,
    chargeDate,
    reminderDayNumber,
    reminderShort: formatShortDate(reminderDate),
    chargeDateShort: formatShortDate(chargeDate),
    chargeDateFull: formatFullDate(chargeDate),
  };
}

export interface RenewalDateInfo {
  date: Date;
  labelShort: string;
  labelFull: string;
}

/**
 * Computes the next billing date for non-trial recurring plans (e.g. Semester = +6 months).
 * Clamps day-of-month so Aug 31 + 6 months resolves to Feb 28/29 instead of overflowing to March.
 */
export function getRenewalDate(now: Date = new Date(), months: number = 6): RenewalDateInfo {
  const targetYear = now.getFullYear() + Math.floor((now.getMonth() + months) / 12);
  const targetMonth = (now.getMonth() + months) % 12;
  const maxDayInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(now.getDate(), maxDayInMonth);
  const date = new Date(targetYear, targetMonth, clampedDay, 10, 0, 0, 0);

  return {
    date,
    labelShort: formatShortDate(date),
    labelFull: formatFullDate(date),
  };
}

export function getContrastTextColor(hex: string, fallbackDark: string): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return fallbackDark;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#06210F' : '#FFFFFF';
}

export interface PaywallFocusSubject {
  id: string;
  code: string;
  name: string;
  color: string;
  percentage: number;
  projectedIfSkip2: number;
  target: number;
  canMiss: number;
  mustAttend: number;
  isBelow: boolean;
  isClose: boolean;
  attended: number;
  absent: number;
  isPlaceholder: boolean;
}

export interface PersonalizedPaywallContext {
  headline: string;
  subtitle: string;
  activeSubjectCount: number;
  atRiskCount: number;
  targetPct: number;
  focusSubject: PaywallFocusSubject;
}

const FALLBACK_FOCUS: PaywallFocusSubject = {
  id: 'preview-cs',
  code: 'CS201',
  name: 'Operating Systems',
  color: '#0A8535',
  percentage: 78.6,
  projectedIfSkip2: 73.3,
  target: 75,
  canMiss: 1,
  mustAttend: 0,
  isBelow: false,
  isClose: false,
  attended: 22,
  absent: 6,
  isPlaceholder: true,
};

/**
 * Computes personalized paywall headline, subtitle, and focus subject
 * directly from the student's local attendance data so the screen feels
 * like a continuation of their own plan rather than a generic ad.
 */
export function buildPersonalizedPaywallContext(input: {
  subjects: Subject[];
  sessions: Session[];
  holidays?: string[];
  globalTargetPct?: number;
  source?: string;
  isPro: boolean;
  isUnlocking: boolean;
}): PersonalizedPaywallContext {
  const targetPct = input.globalTargetPct ?? 75;
  const holidaysSet = new Set(input.holidays ?? []);
  const activeSubjects = input.subjects.filter((s) => !s.archivedAt);
  const activeSubjectCount = activeSubjects.length;

  const computed: PaywallFocusSubject[] = [];
  let atRiskCount = 0;

  for (const sub of activeSubjects) {
    const stats = computeSubjectStats(sub, input.sessions, holidaysSet, targetPct);
    if (stats.totalHeld === 0) continue;

    if (stats.isBelow || stats.isClose || stats.canMiss <= 1) {
      atRiskCount += 1;
    }

    const totalIfSkip2 = stats.totalHeld + 2;
    const projectedIfSkip2 = Math.round((stats.attended / totalIfSkip2) * 1000) / 10;
    const code = (sub.code || sub.name.slice(0, 5)).toUpperCase().trim();

    computed.push({
      id: sub.id,
      code,
      name: sub.name,
      color: sub.color || '#0A8535',
      percentage: stats.percentage,
      projectedIfSkip2,
      target: stats.effectiveTarget,
      canMiss: stats.canMiss,
      mustAttend: stats.mustAttend,
      isBelow: stats.isBelow,
      isClose: stats.isClose,
      attended: stats.attended,
      absent: stats.absent,
      isPlaceholder: false,
    });
  }

  // Pick the riskiest real subject (lowest margin relative to its target)
  computed.sort((a, b) => (a.percentage - a.target) - (b.percentage - b.target));
  const focusSubject = computed[0] ?? {
    ...FALLBACK_FOCUS,
    target: targetPct,
  };

  if (input.isUnlocking) {
    return {
      headline: 'Welcome to Bound Pro.',
      subtitle: 'Attendance planner and home widgets are unlocked.',
      activeSubjectCount,
      atRiskCount,
      targetPct,
      focusSubject,
    };
  }

  if (input.isPro) {
    return {
      headline: 'Bound Pro is active.',
      subtitle: 'Attendance planner and home widgets are ready.',
      activeSubjectCount,
      atRiskCount,
      targetPct,
      focusSubject,
    };
  }

  const isPlannerSource = input.source === 'planner';

  if (isPlannerSource) {
    const headline =
      activeSubjectCount > 1
        ? `Plan all ${activeSubjectCount} subjects together.`
        : 'Plan every absence safely.';
    const subtitle =
      atRiskCount > 0
        ? `See how planned absences affect your ${targetPct}% target before you skip.`
        : 'Check planned absences across every subject plus home screen widgets.';
    return {
      headline,
      subtitle,
      activeSubjectCount,
      atRiskCount,
      targetPct,
      focusSubject,
    };
  }

  if (!focusSubject.isPlaceholder && (focusSubject.isBelow || focusSubject.isClose || focusSubject.canMiss <= 1)) {
    const headline =
      atRiskCount === 1
        ? focusSubject.isBelow
          ? `Bring ${focusSubject.code} back to ${focusSubject.target}%.`
          : `Keep ${focusSubject.code} above ${focusSubject.target}%.`
        : focusSubject.isBelow
        ? `Protect ${atRiskCount} subjects near ${targetPct}%.`
        : `Keep ${atRiskCount} subjects above ${targetPct}%.`;
    const subtitle = 'Plan absences across every subject and mark classes from your home screen.';
    return {
      headline,
      subtitle,
      activeSubjectCount,
      atRiskCount,
      targetPct,
      focusSubject,
    };
  }

  return {
    headline: `Your ${targetPct}% plan is ready.`,
    subtitle:
      activeSubjectCount > 1
        ? `Plan absences across ${activeSubjectCount} subjects and mark classes from your home screen.`
        : 'Plan absences and mark attendance right from your home screen.',
    activeSubjectCount,
    atRiskCount,
    targetPct,
    focusSubject,
  };
}
