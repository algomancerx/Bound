import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planLeaveImpact,
  computeRecoverySchedule,
  findDateUntilSafe,
  getLeavePresetDates,
  formatPlannerDateRange,
  formatRecoverySlotLabel,
  addDaysToDate,
} from '../planner.ts';
import type { Subject, ScheduleSlot, Session, Holiday } from '../../types/index.ts';

function makeSubject(overrides: Partial<Subject> & { id: string; name: string }): Subject {
  return {
    code: overrides.id.toUpperCase(),
    color: '#1E9BFF',
    targetPct: 75,
    baselinePresent: 15,
    baselineAbsent: 5,
    startDate: '2026-08-01',
    endDate: null,
    archivedAt: null,
    createdAt: '2026-08-01T00:00:00Z',
    ...overrides,
  };
}

function makeSlot(overrides: Partial<ScheduleSlot> & { id: string; subjectId: string; weekday: number }): ScheduleSlot {
  return {
    startTime: '09:00',
    endTime: '10:00',
    effectiveFrom: '2026-08-01',
    effectiveTo: null,
    ...overrides,
  };
}

test('planLeaveImpact simulates multi-day absence across subjects, skips holidays, and sorts worst-first', () => {
  const cs = makeSubject({
    id: 'cs201',
    name: 'Data Structures',
    code: 'CS201',
    baselinePresent: 15,
    baselineAbsent: 5, // 75% (right on target)
  });
  const phy = makeSubject({
    id: 'phy101',
    name: 'Physics',
    code: 'PHY101',
    baselinePresent: 18,
    baselineAbsent: 2, // 90%
  });

  // 2026-11-20 is Friday (5), 2026-11-21 Sat (6), 2026-11-22 Sun (0), 2026-11-23 Mon (1)
  const slots: ScheduleSlot[] = [
    makeSlot({ id: 'sl-cs-fri', subjectId: 'cs201', weekday: 5, startTime: '11:00', endTime: '12:00' }),
    makeSlot({ id: 'sl-cs-mon', subjectId: 'cs201', weekday: 1, startTime: '11:00', endTime: '12:00' }),
    makeSlot({ id: 'sl-cs-tue', subjectId: 'cs201', weekday: 2, startTime: '12:00', endTime: '13:00' }),
    makeSlot({ id: 'sl-cs-wed', subjectId: 'cs201', weekday: 3, startTime: '11:00', endTime: '12:00' }),
    makeSlot({ id: 'sl-phy-fri', subjectId: 'phy101', weekday: 5, startTime: '09:00', endTime: '10:00' }),
    makeSlot({ id: 'sl-phy-sat', subjectId: 'phy101', weekday: 6, startTime: '10:00', endTime: '11:00' }),
  ];

  // Mark Saturday 2026-11-21 as a holiday so phy's Sat slot is NOT counted as skipped
  const holidays: Holiday[] = [{ date: '2026-11-21', label: 'Founder Day' }];

  const result = planLeaveImpact({
    subjects: [phy, cs],
    scheduleSlots: slots,
    sessions: [],
    holidays,
    globalTargetPct: 75,
    startDate: '2026-11-20',
    endDate: '2026-11-23',
  });

  assert.equal(result.totalDaysInRange, 4);
  assert.equal(result.holidayDaysExcluded, 1);
  // Fri: CS + PHY (2), Sat: holiday (0), Sun: none (0), Mon: CS (1) => 3 skipped classes
  assert.equal(result.totalSkippedClasses, 3);
  assert.equal(result.affectedSubjectsCount, 2);

  // Before pooled: (15+18)/(20+20) = 33/40 = 82.5%
  assert.equal(result.beforePooled.pooledPercentage, 82.5);
  // After pooled: 33/(40+3) = 33/43 = 76.7%
  assert.equal(result.afterPooled.pooledPercentage, 76.7);

  // Worst-first order: CS201 (dropped below 75%) must be first
  assert.equal(result.subjectImpacts[0].subject.id, 'cs201');
  assert.equal(result.subjectImpacts[1].subject.id, 'phy101');

  const csImpact = result.subjectImpacts[0];
  assert.equal(csImpact.before.percentage, 75);
  // 15 / 22 = 68.18 -> 68.2%
  assert.equal(csImpact.after.percentage, 68.2);
  assert.equal(csImpact.droppedBelowTarget, true);
  assert.equal(csImpact.skippedCount, 2);

  // CS201 needs 6 classes in a row from 15/22 -> (15+6)/(22+6) = 21/28 = 75%
  assert.ok(csImpact.recoveryPlan);
  assert.equal(csImpact.recoveryPlan.mustAttend, 6);
  assert.equal(csImpact.recoveryPlan.classes.length, 6);
  assert.equal(csImpact.recoveryPlan.hitsEndDateBeforeRecovery, false);
  assert.equal(csImpact.recoveryPlan.classes[0].date, '2026-11-24'); // Tue
  assert.equal(csImpact.recoveryPlan.classes[1].date, '2026-11-25'); // Wed
  assert.equal(csImpact.recoveryPlan.projectedRecoveryDate, csImpact.recoveryPlan.classes[5].date);
});

test('computeRecoverySchedule detects shortfall when subject endDate is reached before recovery', () => {
  const cs = makeSubject({
    id: 'cs201',
    name: 'Data Structures',
    code: 'CS201',
    baselinePresent: 14,
    baselineAbsent: 6, // 70% -> mustAttend = 2 to reach 16/22 = 72.7%? Wait: (0.75*20 - 14)/0.25 = 4
    endDate: '2026-11-27', // Only Tue Nov 24 and Wed Nov 25 fit before Fri Nov 27 if Mon/Tue/Wed/Fri
  });

  const slots: ScheduleSlot[] = [
    makeSlot({ id: 'sl-tue', subjectId: 'cs201', weekday: 2, startTime: '11:00', endTime: '12:00' }),
    makeSlot({ id: 'sl-wed', subjectId: 'cs201', weekday: 3, startTime: '11:00', endTime: '12:00' }),
  ];

  // After Mon Nov 23: Nov 24 (Tue), Nov 25 (Wed) => only 2 classes before endDate 2026-11-27, needs 4
  const plan = computeRecoverySchedule(cs, slots, new Set(), '2026-11-23', 4);
  assert.equal(plan.mustAttend, 4);
  assert.equal(plan.classes.length, 2);
  assert.equal(plan.hitsEndDateBeforeRecovery, true);
  assert.equal(plan.shortfallCount, 2);
  assert.equal(plan.projectedRecoveryDate, null);
});

test('planLeaveImpact does not double-count already marked sessions and converts unmarked slots to absent', () => {
  const math = makeSubject({
    id: 'mat101',
    name: 'Calculus',
    code: 'MAT101',
    baselinePresent: 9,
    baselineAbsent: 1, // 90%
  });

  // 2026-12-03 is Thursday (4), 2026-12-04 is Friday (5)
  const slots: ScheduleSlot[] = [
    makeSlot({ id: 'sl-thu', subjectId: 'mat101', weekday: 4, startTime: '09:00', endTime: '10:00' }),
    makeSlot({ id: 'sl-fri', subjectId: 'mat101', weekday: 5, startTime: '09:00', endTime: '10:00' }),
  ];

  const existingSessions: Session[] = [
    // Thursday already marked Present -> should NOT be overwritten as Absent
    {
      id: 'ses-thu',
      subjectId: 'mat101',
      slotId: 'sl-thu',
      date: '2026-12-03',
      startTime: '09:00',
      endTime: '10:00',
      status: 'present',
      markedAt: '2026-12-03T09:05:00Z',
    },
    // Friday is an unmarked placeholder (status: null) -> should be simulated absent once, not duplicated
    {
      id: 'ses-fri',
      subjectId: 'mat101',
      slotId: 'sl-fri',
      date: '2026-12-04',
      startTime: '09:00',
      endTime: '10:00',
      status: null,
      markedAt: null,
    },
  ];

  const result = planLeaveImpact({
    subjects: [math],
    scheduleSlots: slots,
    sessions: existingSessions,
    holidays: [],
    globalTargetPct: 75,
    startDate: '2026-12-03',
    endDate: '2026-12-04',
  });

  // Before: 9 baseline + 1 present Thu = 10/11
  assert.equal(result.subjectImpacts[0].before.attended, 10);
  assert.equal(result.subjectImpacts[0].before.totalHeld, 11);

  // Skipped: only Friday (1 class)
  assert.equal(result.totalSkippedClasses, 1);
  assert.equal(result.subjectImpacts[0].skippedCount, 1);
  assert.equal(result.subjectImpacts[0].after.attended, 10);
  assert.equal(result.subjectImpacts[0].after.absent, 2);
  assert.equal(result.subjectImpacts[0].after.totalHeld, 12);
});

test('planLeaveImpact handles subjects with no upcoming slots when recovery is needed', () => {
  const orphan = makeSubject({
    id: 'his101',
    name: 'History',
    code: 'HIS101',
    baselinePresent: 5,
    baselineAbsent: 5, // 50%, needs 10 classes
  });

  const result = planLeaveImpact({
    subjects: [orphan],
    scheduleSlots: [],
    sessions: [],
    holidays: [],
    globalTargetPct: 75,
    startDate: '2026-12-03',
    endDate: '2026-12-03',
  });

  const impact = result.subjectImpacts[0];
  assert.equal(impact.after.isBelow, true);
  assert.ok(impact.recoveryPlan);
  assert.equal(impact.recoveryPlan.noUpcomingSlots, true);
  assert.equal(impact.recoveryPlan.classes.length, 0);
  assert.equal(impact.recoveryPlan.projectedRecoveryDate, null);
});

test('preset date helpers and label formatters produce expected calendar dates', () => {
  // 2026-12-02 is Wednesday
  const presets = getLeavePresetDates('2026-12-02');
  assert.deepEqual(presets.tomorrow, { startDate: '2026-12-03', endDate: '2026-12-03' });
  assert.deepEqual(presets.thisWeekend, { startDate: '2026-12-05', endDate: '2026-12-06' });
  assert.deepEqual(presets.nextWeek, { startDate: '2026-12-07', endDate: '2026-12-11' });

  assert.equal(addDaysToDate('2026-12-31', 1), '2027-01-01');
  assert.equal(formatPlannerDateRange('2026-11-20', '2026-11-23'), 'Fri 20 – Mon 23');
  assert.equal(formatPlannerDateRange('2026-11-28', '2026-12-02'), 'Sat Nov 28 – Wed Dec 2');
  assert.equal(formatRecoverySlotLabel('2026-12-07', '11:00'), 'Mon 11:00 AM');
});

test('planLeaveImpact with mode=attend simulates present classes and marks reachedTarget', () => {
  const phy = makeSubject({
    id: 'phy101',
    name: 'Physics',
    baselinePresent: 14,
    baselineAbsent: 6, // 70%, needs 4 classes to hit 75% (18/24)
  });

  // Tue (2) & Thu (4) slots
  const slots: ScheduleSlot[] = [
    makeSlot({ id: 'sl-tue', subjectId: 'phy101', weekday: 2 }),
    makeSlot({ id: 'sl-thu', subjectId: 'phy101', weekday: 4 }),
  ];

  // Start Mon 2026-12-07 through Thu 2026-12-17 -> Dec 8, 10, 15, 17 (4 classes)
  const result = planLeaveImpact({
    mode: 'attend',
    subjects: [phy],
    scheduleSlots: slots,
    sessions: [],
    holidays: [],
    globalTargetPct: 75,
    startDate: '2026-12-07',
    endDate: '2026-12-17',
  });

  assert.equal(result.mode, 'attend');
  assert.equal(result.totalSimulatedClasses, 4);
  assert.equal(result.subjectImpacts[0].before.percentage, 70);
  assert.equal(result.subjectImpacts[0].after.percentage, 75);
  assert.equal(result.subjectImpacts[0].reachedTarget, true);
  assert.equal(result.subjectImpacts[0].droppedBelowTarget, false);
  assert.equal(result.afterPooled.subjectsBelowTarget, 0);
});

test('findDateUntilSafe computes exact milestone date matching planLeaveImpact and respects holidays', () => {
  const phy = makeSubject({
    id: 'phy101',
    name: 'Physics',
    baselinePresent: 14,
    baselineAbsent: 6, // needs 4 classes
  });

  const slots: ScheduleSlot[] = [
    makeSlot({ id: 'sl-tue', subjectId: 'phy101', weekday: 2 }),
    makeSlot({ id: 'sl-thu', subjectId: 'phy101', weekday: 4 }),
  ];

  // Mark Thu Dec 10 as a holiday, so 4th class moves from Thu Dec 17 to Tue Dec 22
  const holidays: Holiday[] = [{ date: '2026-12-10', label: 'Holiday' }];

  const safeResult = findDateUntilSafe({
    subjects: [phy],
    scheduleSlots: slots,
    sessions: [],
    holidays,
    globalTargetPct: 75,
    startDate: '2026-12-07',
  });

  assert.equal(safeResult.alreadySafe, false);
  assert.equal(safeResult.reached, true);
  assert.equal(safeResult.endDate, '2026-12-22');
  assert.equal(safeResult.classesNeeded, 4);

  // Verify exact agreement with planLeaveImpact
  const verified = planLeaveImpact({
    mode: 'attend',
    subjects: [phy],
    scheduleSlots: slots,
    sessions: [],
    holidays,
    globalTargetPct: 75,
    startDate: safeResult.startDate,
    endDate: safeResult.endDate,
  });
  assert.equal(verified.afterPooled.subjectsBelowTarget, 0);
  assert.equal(verified.subjectImpacts[0].after.percentage, 75);
});

test('findDateUntilSafe reports alreadySafe when all subjects meet target', () => {
  const math = makeSubject({
    id: 'mat101',
    name: 'Calculus',
    baselinePresent: 18,
    baselineAbsent: 2, // 90%
  });

  const res = findDateUntilSafe({
    subjects: [math],
    scheduleSlots: [makeSlot({ id: 'sl-mon', subjectId: 'mat101', weekday: 1 })],
    sessions: [],
    holidays: [],
    globalTargetPct: 75,
    startDate: '2026-12-07',
  });

  assert.equal(res.alreadySafe, true);
  assert.equal(res.reached, true);
  assert.equal(res.endDate, '2026-12-07');
});
