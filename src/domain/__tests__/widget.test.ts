import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWidgetSnapshot, syncWidgetSnapshot } from '../../utils/widgets.ts';
import type { Subject, Session, Holiday, Settings } from '../../types/index.ts';

function getLocalTodayStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const baseSettings: Settings = {
  id: 1,
  globalTargetPct: 75,
  theme: 'dark',
  primaryCardLabel: 'code',
  dailyReminderEnabled: false,
  dailyReminderTime: '18:00',
  perClassReminderEnabled: false,
  perClassReminderOffsetMinutes: 5,
  sundayDigestEnabled: false,
  hapticFeedbackEnabled: true,
  hasSeededDemo: true,
  hasOnboarded: true,
  lastBackupAt: null,
};

test('buildWidgetSnapshot populates all active subjects with accurate tiers even without today sessions', () => {
  const todayStr = getLocalTodayStr();

  const subjects: Subject[] = [
    {
      id: 'sub-phy',
      name: 'Physics',
      code: 'PHY101',
      color: '#1E9BFF',
      targetPct: 75,
      baselinePresent: 37,
      baselineAbsent: 8,
      startDate: '2026-09-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
    },
    {
      id: 'sub-eco',
      name: 'Economics',
      code: 'ECO110',
      color: '#FFB020',
      targetPct: null, // inherits 75
      baselinePresent: 19,
      baselineAbsent: 6,
      startDate: '2026-09-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
    },
    {
      id: 'sub-cs',
      name: 'Data Structures',
      code: 'CS201',
      color: '#3DDC84',
      targetPct: 75,
      baselinePresent: 17,
      baselineAbsent: 7,
      startDate: '2026-09-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
    },
    {
      id: 'sub-math',
      name: 'Linear Algebra',
      code: 'MATH301',
      color: '#A855F7',
      targetPct: 75,
      baselinePresent: 0,
      baselineAbsent: 0,
      startDate: '2026-09-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
    },
    {
      id: 'sub-archived',
      name: 'Archived Subject',
      code: 'OLD101',
      color: '#5F6B80',
      targetPct: 75,
      baselinePresent: 10,
      baselineAbsent: 0,
      startDate: '2026-09-01',
      endDate: null,
      archivedAt: '2026-10-01T00:00:00Z',
      createdAt: '2026-09-01T00:00:00Z',
    },
  ];

  // Only PHY101 has a session today; ECO110, CS201, MATH301 still must appear in snapshot.subjects
  const sessions: Session[] = [
    {
      id: 'ses-1',
      subjectId: 'sub-phy',
      slotId: 'slot-1',
      date: todayStr,
      startTime: '09:00',
      endTime: '10:00',
      status: null,
      markedAt: null,
    },
  ];

  const snapshot = buildWidgetSnapshot(subjects, sessions, [], baseSettings, true);

  assert.equal(snapshot.sessions.length, 1);
  assert.equal(snapshot.subjects.length, 4);

  const phy = snapshot.subjects.find((s) => s.subjectId === 'sub-phy')!;
  assert.equal(phy.percentage, 82.2);
  assert.equal(phy.tier, 'safe');
  assert.equal(phy.statusLabel, 'Can miss 4');
  assert.equal(phy.attended, 37);
  assert.equal(phy.totalHeld, 45);
  assert.equal(phy.subjectCategory, 'physics');

  const eco = snapshot.subjects.find((s) => s.subjectId === 'sub-eco')!;
  assert.equal(eco.percentage, 76);
  assert.equal(eco.tier, 'warning');
  assert.equal(eco.statusLabel, 'Can miss 0');
  assert.equal(eco.subjectCategory, 'economics');

  const cs = snapshot.subjects.find((s) => s.subjectId === 'sub-cs')!;
  assert.equal(cs.percentage, 70.8);
  assert.equal(cs.tier, 'danger');
  assert.equal(cs.statusLabel, 'Attend next 4');
  assert.equal(cs.subjectCategory, 'computer-science');

  const math = snapshot.subjects.find((s) => s.subjectId === 'sub-math')!;
  assert.equal(math.totalHeld, 0);
  assert.equal(math.tier, 'neutral');
  assert.equal(math.statusLabel, 'No classes yet');
  assert.equal(math.subjectCategory, 'mathematics');

  assert.equal(snapshot.sessions[0].subjectCategory, 'physics');
});

test('syncWidgetSnapshot recognizes holiday state and falls back safely without native module', () => {
  const todayStr = getLocalTodayStr();
  const holidays: Holiday[] = [{ date: todayStr, label: 'National Holiday' }];

  const snapshot = buildWidgetSnapshot([], [], holidays, baseSettings, false);
  assert.equal(snapshot.isHoliday, true);
  assert.equal(snapshot.holidayLabel, 'National Holiday');
  assert.equal(snapshot.isPro, false);

  const result = syncWidgetSnapshot([], [], holidays, baseSettings, false);
  assert.equal(typeof result, 'boolean');
});

test('buildWidgetSnapshot places unmarked sessions at the top and marked sessions below chronologically', () => {
  const todayStr = getLocalTodayStr();
  const subjects: Subject[] = [
    {
      id: 'sub-phy',
      name: 'Physics',
      code: 'PHY101',
      color: '#3DDC84',
      targetPct: null,
      baselinePresent: 10,
      baselineAbsent: 2,
      startDate: '2026-01-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-01-01',
    },
  ];
  const sessions: Session[] = [
    {
      id: 'ses-1',
      subjectId: 'sub-phy',
      slotId: 'slot-1',
      date: todayStr,
      startTime: '09:00',
      endTime: '10:00',
      status: 'present',
      markedAt: '2026-11-30T09:05:00.000Z',
    },
    {
      id: 'ses-2',
      subjectId: 'sub-phy',
      slotId: 'slot-2',
      date: todayStr,
      startTime: '11:00',
      endTime: '12:00',
      status: null,
      markedAt: null,
    },
    {
      id: 'ses-3',
      subjectId: 'sub-phy',
      slotId: 'slot-3',
      date: todayStr,
      startTime: '10:00',
      endTime: '11:00',
      status: null,
      markedAt: null,
    },
    {
      id: 'ses-4',
      subjectId: 'sub-phy',
      slotId: 'slot-4',
      date: todayStr,
      startTime: '08:00',
      endTime: '09:00',
      status: 'absent',
      markedAt: '2026-11-30T08:05:00.000Z',
    },
  ];

  const snapshot = buildWidgetSnapshot(subjects, sessions, [], baseSettings, true);
  assert.deepEqual(
    snapshot.sessions.map((s) => s.sessionId),
    ['ses-3', 'ses-2', 'ses-4', 'ses-1']
  );
});

test('buildWidgetSnapshot handles 30+ sessions, unknown category fallback, and deleted subjects safely', () => {
  const todayStr = getLocalTodayStr();
  const subjects: Subject[] = [
    {
      id: 'sub-unknown',
      name: 'Unclassified Special Seminar With A Very Very Long Subject Title That Should Still Work',
      code: 'USS9999',
      color: '#1E9BFF',
      targetPct: null,
      baselinePresent: 5,
      baselineAbsent: 1,
      startDate: '2026-01-01',
      endDate: null,
      archivedAt: null,
      createdAt: '2026-01-01',
    },
  ];

  const sessions: Session[] = Array.from({ length: 32 }, (_, idx) => {
    const hour = String(8 + (idx % 12)).padStart(2, '0');
    const min = String((idx * 5) % 60).padStart(2, '0');
    return {
      id: `ses-${idx}`,
      subjectId: idx === 31 ? 'deleted-sub' : 'sub-unknown',
      slotId: `slot-${idx}`,
      date: todayStr,
      startTime: `${hour}:${min}`,
      endTime: `${hour}:${min}`,
      status: idx % 3 === 0 ? 'present' : null,
      markedAt: idx % 3 === 0 ? '2026-12-21T08:00:00.000Z' : null,
    };
  });

  const snapshot = buildWidgetSnapshot(subjects, sessions, [], baseSettings, true);
  // Deleted subject session is skipped from sessionItems
  assert.equal(snapshot.sessions.length, 31);
  assert.equal(snapshot.subjects[0].subjectCategory, 'general');

  // All unmarked items must precede all marked items
  let seenMarked = false;
  for (const item of snapshot.sessions) {
    if (item.status !== null) {
      seenMarked = true;
    } else {
      assert.equal(seenMarked, false, 'Unmarked session appeared after a marked session');
    }
  }
});

test('buildWidgetSnapshot includes a 7-day rolling schedule map for automatic midnight rollover', () => {
  const todayStr = getLocalTodayStr();
  const snapshot = buildWidgetSnapshot([], [], [], baseSettings, true);
  assert.ok(snapshot.days, 'Expected snapshot.days to be defined');
  assert.equal(Object.keys(snapshot.days).length, 7);
  assert.ok(snapshot.days[todayStr], `Expected snapshot.days to contain today (${todayStr})`);
  assert.equal(snapshot.days[todayStr].formattedDate, snapshot.formattedDate);
  assert.equal(snapshot.days[todayStr].isHoliday, snapshot.isHoliday);
});