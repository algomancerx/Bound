import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDERED_PLANS,
  PLANS,
  getTrialDates,
  getRenewalDate,
  formatShortDate,
  formatFullDate,
  buildPersonalizedPaywallContext,
  getContrastTextColor,
} from '../paywall.ts';
import type { Subject, Session } from '../../types/index.ts';

function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: 'sub-1',
    name: 'Operating Systems',
    code: 'CS201',
    color: '#0A8535',
    targetPct: 75,
    baselinePresent: 17,
    baselineAbsent: 6,
    startDate: '2026-08-01',
    endDate: null,
    archivedAt: null,
    createdAt: '2026-08-01T00:00:00Z',
    ...overrides,
  };
}

test('ORDERED_PLANS anchors Full Year before This Semester with fair savings math', () => {
  assert.equal(ORDERED_PLANS.length, 2);
  assert.equal(ORDERED_PLANS[0].id, 'yearly');
  assert.equal(ORDERED_PLANS[1].id, 'semester');
  assert.equal(PLANS.yearly.originalPrice, '₹198');
  assert.equal(PLANS.yearly.monthlyNumber, 12);
  assert.equal(PLANS.semester.monthlyNumber, 17);
  assert.equal(PLANS.yearly.trialDays, 7);
  assert.equal(PLANS.semester.trialDays, 0);
});

test('getTrialDates computes exact dynamic reminder and charge dates', () => {
  const now = new Date(2026, 11, 20, 14, 30, 0); // Dec 20, 2026
  const schedule = getTrialDates(now, 7, 2);

  assert.equal(schedule.reminderDayNumber, 5);
  assert.equal(schedule.reminderShort, 'Dec 25');
  assert.equal(schedule.chargeDateShort, 'Dec 27');
  assert.equal(schedule.chargeDateFull, 'Dec 27, 2026');
  assert.equal(schedule.reminderDate.getHours(), 10);
});

test('getTrialDates rolls cleanly across year boundary', () => {
  const now = new Date(2026, 11, 28, 9, 0, 0); // Dec 28, 2026
  const schedule = getTrialDates(now, 7, 2);

  assert.equal(schedule.reminderShort, 'Jan 2');
  assert.equal(schedule.chargeDateShort, 'Jan 4');
  assert.equal(schedule.chargeDateFull, 'Jan 4, 2027');
});

test('getRenewalDate clamps end-of-month dates cleanly', () => {
  const aug31 = new Date(2026, 7, 31, 10, 0, 0); // Aug 31, 2026
  const renewal = getRenewalDate(aug31, 6);
  assert.equal(renewal.labelShort, 'Feb 28');
  assert.equal(renewal.labelFull, 'Feb 28, 2027');
  assert.equal(formatShortDate(renewal.date), 'Feb 28');
  assert.equal(formatFullDate(renewal.date), 'Feb 28, 2027');
});

test('buildPersonalizedPaywallContext picks riskiest subject for headline and focus card', () => {
  const safeSub = makeSubject({
    id: 'sub-safe',
    code: 'MA101',
    name: 'Calculus',
    baselinePresent: 27,
    baselineAbsent: 3, // 90%
  });
  const riskySub = makeSubject({
    id: 'sub-risk',
    code: 'CS201',
    name: 'Operating Systems',
    baselinePresent: 17,
    baselineAbsent: 6, // 73.9%
  });

  const ctx = buildPersonalizedPaywallContext({
    subjects: [safeSub, riskySub],
    sessions: [] as Session[],
    globalTargetPct: 75,
    isPro: false,
    isUnlocking: false,
  });

  assert.equal(ctx.focusSubject.code, 'CS201');
  assert.equal(ctx.focusSubject.isPlaceholder, false);
  assert.equal(ctx.atRiskCount, 1);
  assert.equal(ctx.headline, 'Bring CS201 back to 75%.');

  const closeSub = makeSubject({
    id: 'sub-close',
    code: 'PHY101',
    name: 'Physics',
    baselinePresent: 19,
    baselineAbsent: 6, // 76% (above target, close)
  });
  const closeCtx = buildPersonalizedPaywallContext({
    subjects: [safeSub, closeSub],
    sessions: [] as Session[],
    globalTargetPct: 75,
    isPro: false,
    isUnlocking: false,
  });
  assert.equal(closeCtx.headline, 'Keep PHY101 above 75%.');
});

test('buildPersonalizedPaywallContext tailors copy for planner source and empty data', () => {
  const plannerCtx = buildPersonalizedPaywallContext({
    subjects: [makeSubject({ id: 'a' }), makeSubject({ id: 'b', code: 'DB301' })],
    sessions: [],
    globalTargetPct: 75,
    source: 'planner',
    isPro: false,
    isUnlocking: false,
  });
  assert.equal(plannerCtx.headline, 'Plan all 2 subjects together.');

  const emptyCtx = buildPersonalizedPaywallContext({
    subjects: [],
    sessions: [],
    globalTargetPct: 80,
    isPro: false,
    isUnlocking: false,
  });
  assert.equal(emptyCtx.headline, 'Your 80% plan is ready.');
  assert.equal(emptyCtx.focusSubject.isPlaceholder, true);
  assert.equal(emptyCtx.focusSubject.target, 80);
});

test('getContrastTextColor returns readable foreground for light and dark hexes', () => {
  assert.equal(getContrastTextColor('#3DDC84', '#FFFFFF'), '#06210F');
  assert.equal(getContrastTextColor('#0A8535', '#06210F'), '#FFFFFF');
});
