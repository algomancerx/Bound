import { create } from 'zustand';
import { Haptics } from '../utils/haptics';
import {
  Subject,
  ScheduleSlot,
  Session,
  Holiday,
  Settings,
  AttendanceStatus,
  SubjectStats,
  PooledStats,
} from '../types';
import { expoDb, initDatabase } from '../db/client';
import { seedDemoData } from '../db/seed';
import {
  computeSubjectStats,
  computePooledStats,
  generateUUID,
  isSlotEffectiveOnDate,
  isSubjectActiveOnDate,
  getTodayDateString,
  diffScheduleSlots,
  filterVisibleSessionsForDate,
} from '../domain/attendance';
import {
  syncScheduledNotifications,
  dismissPresentedNotificationForSession,
  dismissPresentedNotificationsForDate,
  NOTIFICATION_ACTIONS,
} from '../utils/notifications';
import { validateBackupPayload } from '../domain/backup';
import {
  syncWidgetSnapshot,
  getWidgetProStatus,
  setWidgetProStatus,
  consumePendingWidgetActions,
} from '../utils/widgets';

let notificationSyncTimer: ReturnType<typeof setTimeout> | null = null;
const debouncedSyncNotifications = (
  settings: Settings,
  subjects: Subject[],
  scheduleSlots: ScheduleSlot[],
  sessions: Session[],
  holidays: Holiday[]
) => {
  if (notificationSyncTimer) {
    clearTimeout(notificationSyncTimer);
  }
  notificationSyncTimer = setTimeout(() => {
    syncScheduledNotifications(settings, subjects, scheduleSlots, sessions, holidays);
    notificationSyncTimer = null;
  }, 400);
};

/**
 * Applies any pending attendance markings queued by native Android widgets into
 * expo-sqlite and returns the reconciled session list.
 */
const reconcilePendingWidgetActions = (sessions: Session[]): Session[] => {
  const pending = consumePendingWidgetActions();
  if (pending.length === 0) return sessions;

  const byId = new Map(pending.map((a) => [a.sessionId, a]));
  let mutated = false;

  const next = sessions.map((session) => {
    const action = byId.get(session.id);
    if (!action) return session;

    const shouldApply =
      !session.markedAt ||
      !action.markedAt ||
      action.markedAt >= session.markedAt ||
      session.status !== action.status;

    if (!shouldApply) return session;

    try {
      expoDb.runSync('UPDATE sessions SET status = ?, marked_at = ? WHERE id = ?', [
        action.status,
        action.status ? action.markedAt : null,
        action.sessionId,
      ]);
      mutated = true;
      return {
        ...session,
        status: action.status as AttendanceStatus,
        markedAt: action.status ? action.markedAt : null,
      };
    } catch (e) {
      console.warn('Failed to apply pending widget action:', e);
      return session;
    }
  });

  return mutated ? next : sessions;
};

interface AttendanceStoreState {
  subjects: Subject[];
  scheduleSlots: ScheduleSlot[];
  sessions: Session[];
  holidays: Holiday[];
  settings: Settings;
  selectedDate: string;
  statsFilter: 'month' | 'week';
  isLoading: boolean;
  initError: string | null;

  // Actions
  initialize: () => void;
  resetToToday: () => void;
  setSelectedDate: (date: string) => void;
  setStatsFilter: (filter: 'month' | 'week') => void;
  markSession: (sessionId: string, status: AttendanceStatus) => void;
  setSessionStatus: (sessionId: string, status: AttendanceStatus) => void;
  recordAttendanceFromNotification: (payload: {
    actionIdentifier: string;
    sessionId?: string;
    slotId?: string;
    subjectId?: string;
    startTime?: string;
    date: string;
  }) => boolean;
  batchMarkDay: (dateStr: string) => number;
  toggleHoliday: (dateStr: string, label?: string) => void;
  addExtraClass: (
    subjectId: string,
    dateStr: string,
    startTime: string,
    endTime: string
  ) => void;
  saveSubject: (
    subjectData: {
      id?: string;
      name: string;
      code: string;
      color: string;
      targetPct: number | null;
      baselinePresent: number;
      baselineAbsent: number;
      startDate: string;
      endDate: string | null;
    },
    slots: {
      weekday: number;
      startTime: string;
      endTime: string;
    }[]
  ) => void;
  archiveSubject: (id: string) => void;
  deleteSubject: (id: string) => void;
  updateSettings: (partial: Partial<Settings>) => void;
  completeOnboarding: (options: {
    targetPct: number;
    loadSampleData: boolean;
    enableReminders: boolean;
    sundayDigestEnabled?: boolean;
  }) => Promise<void>;
  resetOnboarding: () => void;
  restoreFromBackup: (payload: any) => boolean;
  resetToDemo: () => void;
  clearAllData: () => void;

  // Widget & Pro Entitlement
  isPro: boolean;
  setPro: (isPro: boolean) => void;
  syncWidget: () => void;
  refreshFromDb: () => void;

  // Getters
  getAllSubjectStats: () => SubjectStats[];
  getPooledStats: () => PooledStats;
  getSessionsForDate: (dateStr: string) => Session[];
  isDateHoliday: (dateStr: string) => boolean;
}

const DEFAULT_SETTINGS: Settings = {
  id: 1,
  globalTargetPct: 75,
  theme: 'system',
  primaryCardLabel: 'name',
  dailyReminderEnabled: false,
  dailyReminderTime: '18:00',
  perClassReminderEnabled: false,
  perClassReminderOffsetMinutes: 5,
  sundayDigestEnabled: false,
  hapticFeedbackEnabled: true,
  hasSeededDemo: false,
  hasOnboarded: false,
  lastBackupAt: null,
};

// Default reference date is dynamic real-time today
const DEFAULT_DATE = getTodayDateString();

export const useAttendanceStore = create<AttendanceStoreState>((set, get) => ({
  subjects: [],
  scheduleSlots: [],
  sessions: [],
  holidays: [],
  settings: DEFAULT_SETTINGS,
  selectedDate: DEFAULT_DATE,
  statsFilter: 'week',
  isLoading: true,
  initError: null,
  isPro: getWidgetProStatus(),

  setPro: (isPro: boolean) => {
    setWidgetProStatus(isPro);
    set({ isPro });
    get().syncWidget();
  },

  syncWidget: () => {
    const { subjects, sessions, holidays, settings, isPro } = get();
    syncWidgetSnapshot(subjects, sessions, holidays, settings, isPro);
  },

  refreshFromDb: () => {
    try {
      const sessionsRaw = expoDb.getAllSync<any>(
        'SELECT * FROM sessions ORDER BY start_time ASC'
      );
      const sessions: Session[] = reconcilePendingWidgetActions(
        sessionsRaw.map((r) => ({
          id: r.id,
          subjectId: r.subject_id,
          slotId: r.slot_id,
          date: r.date,
          startTime: r.start_time,
          endTime: r.end_time,
          status: r.status as AttendanceStatus,
          markedAt: r.marked_at,
        }))
      );
      set({ sessions });
      get().syncWidget();
    } catch (e) {
      console.warn('Failed to refresh from DB:', e);
    }
  },

  initialize: () => {
    try {
      set({ isLoading: true, initError: null });
      initDatabase();

      // Read settings
      const settingsRows = expoDb.getAllSync<any>('SELECT * FROM settings WHERE id = 1');
      let currentSettings = DEFAULT_SETTINGS;
      if (settingsRows.length > 0) {
        const s = settingsRows[0];
        currentSettings = {
          id: s.id,
          globalTargetPct: s.global_target_pct,
          theme: s.theme,
          primaryCardLabel: s.primary_card_label,
          dailyReminderEnabled: Boolean(s.daily_reminder_enabled),
          dailyReminderTime: s.daily_reminder_time,
          perClassReminderEnabled: Boolean(s.per_class_reminder_enabled),
          perClassReminderOffsetMinutes: s.per_class_reminder_offset_minutes,
          sundayDigestEnabled: Boolean(s.sunday_digest_enabled),
          hapticFeedbackEnabled: s.haptic_feedback_enabled !== undefined ? Boolean(s.haptic_feedback_enabled) : true,
          hasSeededDemo: Boolean(s.has_seeded_demo),
          hasOnboarded: Boolean(s.has_onboarded),
          lastBackupAt: s.last_backup_at ?? null,
        };
      }

      // Load all tables into memory
      const subjectsRaw = expoDb.getAllSync<any>(
        'SELECT * FROM subjects ORDER BY created_at ASC'
      );
      const subjects: Subject[] = subjectsRaw.map((r) => ({
        id: r.id,
        name: r.name,
        code: r.code,
        color: r.color,
        targetPct: r.target_pct,
        baselinePresent: r.baseline_present,
        baselineAbsent: r.baseline_absent,
        startDate: r.start_date,
        endDate: r.end_date,
        archivedAt: r.archived_at,
        createdAt: r.created_at,
      }));

      const slotsRaw = expoDb.getAllSync<any>('SELECT * FROM schedule_slots');
      const scheduleSlots: ScheduleSlot[] = slotsRaw.map((r) => ({
        id: r.id,
        subjectId: r.subject_id,
        weekday: r.weekday,
        startTime: r.start_time,
        endTime: r.end_time,
        effectiveFrom: r.effective_from,
        effectiveTo: r.effective_to,
      }));

      const sessionsRaw = expoDb.getAllSync<any>(
        'SELECT * FROM sessions ORDER BY start_time ASC'
      );
      const sessions: Session[] = reconcilePendingWidgetActions(
        sessionsRaw.map((r) => ({
          id: r.id,
          subjectId: r.subject_id,
          slotId: r.slot_id,
          date: r.date,
          startTime: r.start_time,
          endTime: r.end_time,
          status: r.status as AttendanceStatus,
          markedAt: r.marked_at,
        }))
      );

      const holidaysRaw = expoDb.getAllSync<any>('SELECT * FROM holidays');
      const holidays: Holiday[] = holidaysRaw.map((r) => ({
        date: r.date,
        label: r.label,
      }));

      const today = getTodayDateString();
      set({
        subjects,
        scheduleSlots,
        sessions,
        holidays,
        settings: currentSettings,
        selectedDate: today,
        isLoading: false,
        initError: null,
      });

      // Ensure sessions for today are generated
      get().getSessionsForDate(today);

      // Reschedule reminders
      syncScheduledNotifications(currentSettings, subjects, scheduleSlots, sessions, holidays);

      // Resync widget snapshot
      get().syncWidget();
    } catch (e: any) {
      console.error('Failed to initialize database:', e);
      set({ isLoading: false, initError: e?.message || 'Failed to initialize database' });
    }
  },

  resetToToday: () => {
    const today = getTodayDateString();
    set({ selectedDate: today });
    get().getSessionsForDate(today);
  },

  setSelectedDate: (date: string) => {
    set({ selectedDate: date });
    // Trigger session generation if needed
    get().getSessionsForDate(date);
  },

  setStatsFilter: (filter: 'month' | 'week') => {
    set({ statsFilter: filter });
  },

  markSession: (sessionId: string, newStatus: AttendanceStatus) => {
    const { sessions } = get();
    const existing = sessions.find((s) => s.id === sessionId);
    if (!existing) return;

    // Toggle back to null if tapped again
    const finalStatus: AttendanceStatus =
      existing.status === newStatus ? null : newStatus;
    const markedAt = finalStatus ? new Date().toISOString() : null;

    // Optimistic update
    const updatedSessions = sessions.map((s) =>
      s.id === sessionId ? { ...s, status: finalStatus, markedAt } : s
    );
    set({ sessions: updatedSessions });

    // Haptics feedback
    try {
      if (finalStatus === 'present') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else if (finalStatus === 'absent') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else {
        Haptics.selectionAsync();
      }
    } catch {
      // Haptics safe fallback
    }

    // Persist to SQLite
    expoDb.runSync(
      'UPDATE sessions SET status = ?, marked_at = ? WHERE id = ?',
      [finalStatus, markedAt, sessionId]
    );

    // If marked as present or absent, clear any lingering notification from the tray
    if (finalStatus) {
      dismissPresentedNotificationForSession(existing);
    }

    // Reschedule notifications to reflect updated attendance calculations
    debouncedSyncNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      updatedSessions,
      get().holidays
    );
    get().syncWidget();
  },

  setSessionStatus: (sessionId: string, newStatus: AttendanceStatus) => {
    const { sessions } = get();
    const existing = sessions.find((s) => s.id === sessionId);
    if (!existing) return;

    const markedAt = newStatus ? new Date().toISOString() : null;

    // Direct non-toggling assignment
    const updatedSessions = sessions.map((s) =>
      s.id === sessionId ? { ...s, status: newStatus, markedAt } : s
    );
    set({ sessions: updatedSessions });

    // Persist to SQLite
    expoDb.runSync(
      'UPDATE sessions SET status = ?, marked_at = ? WHERE id = ?',
      [newStatus, markedAt, sessionId]
    );

    // If marked as present or absent, clear any lingering notification from the tray
    if (newStatus) {
      dismissPresentedNotificationForSession(existing);
    }

    // Reschedule notifications to reflect updated attendance calculations
    debouncedSyncNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      updatedSessions,
      get().holidays
    );
    get().syncWidget();
  },

  recordAttendanceFromNotification: ({
    actionIdentifier,
    sessionId,
    slotId,
    subjectId,
    startTime,
    date,
  }: {
    actionIdentifier: string;
    sessionId?: string;
    slotId?: string;
    subjectId?: string;
    startTime?: string;
    date: string;
  }): boolean => {
    // 1. Ensure database and store tables are loaded into memory
    if (get().isLoading || get().subjects.length === 0) {
      get().initialize();
    }

    const isPresent = actionIdentifier === NOTIFICATION_ACTIONS.MARK_PRESENT;
    const isAbsent = actionIdentifier === NOTIFICATION_ACTIONS.MARK_ABSENT;
    if (!isPresent && !isAbsent) return false;

    const targetStatus: AttendanceStatus = isPresent ? 'present' : 'absent';
    const targetDate = date || getTodayDateString();

    // 2. Ensure sessions for this date are generated from schedule slots
    let daySessions = get().getSessionsForDate(targetDate);

    // 3. Find matching session
    let session = daySessions.find(
      (s: Session) =>
        (sessionId && s.id === sessionId) ||
        (slotId && s.slotId === slotId) ||
        (subjectId && s.subjectId === subjectId && (!startTime || s.startTime === startTime)) ||
        (subjectId && s.subjectId === subjectId)
    );

    // 4. If still not found, but we have a valid subject (e.g. test alert or extra class),
    // create the session for targetDate so the attendance action is never lost
    if (!session && subjectId) {
      const subject = get().subjects.find((s) => s.id === subjectId);
      if (subject) {
        const newSessionId = sessionId || generateUUID();
        const start = startTime || '10:00';
        const [sh, sm] = start.split(':').map(Number);
        const endH = isNaN(sh) ? 11 : (sh + 1) % 24;
        const end = `${String(endH).padStart(2, '0')}:${String(sm || 0).padStart(2, '0')}`;

        try {
          expoDb.runSync(
            `INSERT OR IGNORE INTO sessions (id, subject_id, slot_id, date, start_time, end_time, status, marked_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
            [
              newSessionId,
              subject.id,
              slotId && slotId !== 'test-slot' ? slotId : null,
              targetDate,
              start,
              end,
            ]
          );
        } catch (e) {
          console.warn('Failed to insert session from notification:', e);
        }

        daySessions = get().getSessionsForDate(targetDate);
        session = daySessions.find(
          (s: Session) => s.id === newSessionId || (s.subjectId === subject.id && s.date === targetDate)
        );
      }
    }

    if (!session) {
      return false;
    }

    // 5. Explicitly assign status (no toggle)
    get().setSessionStatus(session.id, targetStatus);
    return true;
  },

  batchMarkDay: (dateStr: string): number => {
    const daySessions = get().getSessionsForDate(dateStr);
    const now = new Date().toISOString();
    const { sessions } = get();

    const idsToUpdate: string[] = [];
    const updatedSessions = sessions.map((s) => {
      if (s.date === dateStr && s.status === null) {
        idsToUpdate.push(s.id);
        return { ...s, status: 'present' as AttendanceStatus, markedAt: now };
      }
      return s;
    });

    if (idsToUpdate.length === 0) return 0;

    set({ sessions: updatedSessions });
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    // Persist
    for (const id of idsToUpdate) {
      expoDb.runSync(
        'UPDATE sessions SET status = "present", marked_at = ? WHERE id = ?',
        [now, id]
      );
    }

    // Clear any active notifications for today's sessions from the status bar
    for (const s of daySessions) {
      dismissPresentedNotificationForSession(s);
    }

    // Reschedule notifications to reflect updated attendance calculations
    debouncedSyncNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      updatedSessions,
      get().holidays
    );
    get().syncWidget();

    return idsToUpdate.length;
  },

  toggleHoliday: (dateStr: string, label: string = 'Holiday') => {
    const { holidays } = get();
    const exists = holidays.some((h) => h.date === dateStr);

    let updatedHolidays: Holiday[];
    if (exists) {
      updatedHolidays = holidays.filter((h) => h.date !== dateStr);
      set({ holidays: updatedHolidays });
      expoDb.runSync('DELETE FROM holidays WHERE date = ?', [dateStr]);
    } else {
      const newHoliday: Holiday = { date: dateStr, label };
      updatedHolidays = [...holidays, newHoliday];
      set({ holidays: updatedHolidays });
      expoDb.runSync('INSERT INTO holidays (date, label) VALUES (?, ?)', [
        dateStr,
        label,
      ]);
      // When marked as holiday, immediately dismiss any active or delivered notifications for this date from the tray
      dismissPresentedNotificationsForDate(dateStr).catch(() => {});
    }

    debouncedSyncNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      get().sessions,
      updatedHolidays
    );
    get().syncWidget();
  },

  addExtraClass: (
    subjectId: string,
    dateStr: string,
    startTime: string,
    endTime: string
  ) => {
    const subjectExists = get().subjects.some(
      (s) => s.id === subjectId && !s.archivedAt
    );
    if (!subjectExists) {
      console.warn('Cannot add extra class: Subject does not exist or is archived:', subjectId);
      return;
    }

    const newSession: Session = {
      id: generateUUID(),
      subjectId,
      slotId: null,
      date: dateStr,
      startTime,
      endTime,
      status: null,
      markedAt: null,
    };

    const updatedSessions = [...get().sessions, newSession];
    set({ sessions: updatedSessions });

    try {
      expoDb.runSync(
        `INSERT INTO sessions (id, subject_id, slot_id, date, start_time, end_time, status, marked_at)
         VALUES (?, ?, NULL, ?, ?, ?, NULL, NULL)`,
        [newSession.id, subjectId, dateStr, startTime, endTime]
      );
    } catch (err) {
      console.error('Failed to insert extra class session into database:', err);
    }

    debouncedSyncNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      updatedSessions,
      get().holidays
    );
  },

  saveSubject: (subjectData, slots) => {
    const isEdit = Boolean(subjectData.id);
    const subjectId = subjectData.id || generateUUID();
    const now = new Date().toISOString();
    const effectiveDateStr = getTodayDateString();

    if (isEdit) {
      // 1. Update Subject
      expoDb.runSync(
        `UPDATE subjects SET 
          name = ?, code = ?, color = ?, target_pct = ?, 
          baseline_present = ?, baseline_absent = ?, start_date = ?, end_date = ?
         WHERE id = ?`,
        [
          subjectData.name,
          subjectData.code,
          subjectData.color,
          subjectData.targetPct,
          subjectData.baselinePresent,
          subjectData.baselineAbsent,
          subjectData.startDate,
          subjectData.endDate,
          subjectId,
        ]
      );

      // 2. Non-destructive timetable versioning: preserve unchanged slots so existing
      // slot IDs and linked sessions stay intact when editing baseline counts or metadata.
      const activeExistingSlots = get().scheduleSlots.filter(
        (s) =>
          s.subjectId === subjectId &&
          (s.effectiveTo === null || s.effectiveTo >= effectiveDateStr)
      );
      const { retiredSlots, addedSlots } = diffScheduleSlots(
        activeExistingSlots,
        slots
      );

      if (retiredSlots.length > 0) {
        const [ey, em, ed] = effectiveDateStr.split('-').map(Number);
        const yesterdayStr = new Date(Date.UTC(ey, em - 1, ed - 1))
          .toISOString()
          .slice(0, 10);

        for (const retired of retiredSlots) {
          expoDb.runSync(
            `UPDATE schedule_slots SET effective_to = ? WHERE id = ?`,
            [yesterdayStr, retired.id]
          );
          // Remove unmarked session placeholders from today onward for retired slots
          // while preserving any historical or already-marked attendance records.
          expoDb.runSync(
            `DELETE FROM sessions WHERE slot_id = ? AND date >= ? AND status IS NULL`,
            [retired.id, effectiveDateStr]
          );
        }
      }

      // Insert only genuinely new or modified slots with effectiveFrom = today
      for (const slot of addedSlots) {
        const newSlotId = generateUUID();
        expoDb.runSync(
          `INSERT INTO schedule_slots (id, subject_id, weekday, start_time, end_time, effective_from, effective_to)
           VALUES (?, ?, ?, ?, ?, ?, NULL)`,
          [
            newSlotId,
            subjectId,
            slot.weekday,
            slot.startTime,
            slot.endTime,
            effectiveDateStr,
          ]
        );
      }
    } else {
      // Insert new Subject
      expoDb.runSync(
        `INSERT INTO subjects (id, name, code, color, target_pct, baseline_present, baseline_absent, start_date, end_date, archived_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
        [
          subjectId,
          subjectData.name,
          subjectData.code,
          subjectData.color,
          subjectData.targetPct,
          subjectData.baselinePresent,
          subjectData.baselineAbsent,
          subjectData.startDate,
          subjectData.endDate,
          now,
        ]
      );

      // Insert slots
      for (const slot of slots) {
        const slotId = generateUUID();
        expoDb.runSync(
          `INSERT INTO schedule_slots (id, subject_id, weekday, start_time, end_time, effective_from, effective_to)
           VALUES (?, ?, ?, ?, ?, ?, NULL)`,
          [slotId, subjectId, slot.weekday, slot.startTime, slot.endTime, subjectData.startDate]
        );
      }
    }

    // Refresh state
    get().initialize();
  },

  archiveSubject: (id: string) => {
    const now = new Date().toISOString();
    expoDb.runSync('UPDATE subjects SET archived_at = ? WHERE id = ?', [now, id]);
    const updatedSubjects = get().subjects.map((s) =>
      s.id === id ? { ...s, archivedAt: now } : s
    );
    set({ subjects: updatedSubjects });
    debouncedSyncNotifications(
      get().settings,
      updatedSubjects,
      get().scheduleSlots,
      get().sessions,
      get().holidays
    );
    get().syncWidget();
  },

  deleteSubject: (id: string) => {
    expoDb.runSync('DELETE FROM subjects WHERE id = ?', [id]);
    const updatedSubjects = get().subjects.filter((s) => s.id !== id);
    const updatedSlots = get().scheduleSlots.filter((slot) => slot.subjectId !== id);
    const updatedSessions = get().sessions.filter((ses) => ses.subjectId !== id);
    set({
      subjects: updatedSubjects,
      scheduleSlots: updatedSlots,
      sessions: updatedSessions,
    });
    debouncedSyncNotifications(
      get().settings,
      updatedSubjects,
      updatedSlots,
      updatedSessions,
      get().holidays
    );
    get().syncWidget();
  },

  updateSettings: (partial: Partial<Settings>) => {
    const current = get().settings;
    const updated = { ...current, ...partial };
    set({ settings: updated });

    expoDb.runSync(
      `UPDATE settings SET 
        global_target_pct = ?, theme = ?, primary_card_label = ?,
        daily_reminder_enabled = ?, daily_reminder_time = ?,
        per_class_reminder_enabled = ?, per_class_reminder_offset_minutes = ?,
        sunday_digest_enabled = ?, haptic_feedback_enabled = ?,
        has_seeded_demo = ?, has_onboarded = ?, last_backup_at = ?
       WHERE id = 1`,
      [
        updated.globalTargetPct,
        updated.theme,
        updated.primaryCardLabel,
        updated.dailyReminderEnabled ? 1 : 0,
        updated.dailyReminderTime,
        updated.perClassReminderEnabled ? 1 : 0,
        updated.perClassReminderOffsetMinutes,
        updated.sundayDigestEnabled ? 1 : 0,
        updated.hapticFeedbackEnabled ? 1 : 0,
        updated.hasSeededDemo ? 1 : 0,
        updated.hasOnboarded ? 1 : 0,
        updated.lastBackupAt ?? null,
      ]
    );

    // Sync notification schedules
    debouncedSyncNotifications(
      updated,
      get().subjects,
      get().scheduleSlots,
      get().sessions,
      get().holidays
    );
    get().syncWidget();
  },

  completeOnboarding: async (options: {
    targetPct: number;
    loadSampleData: boolean;
    enableReminders: boolean;
    sundayDigestEnabled?: boolean;
  }) => {
    if (options.loadSampleData) {
      seedDemoData(getTodayDateString(), options.targetPct);
    } else {
      expoDb.execSync(`
        DELETE FROM sessions;
        DELETE FROM schedule_slots;
        DELETE FROM subjects;
        DELETE FROM holidays;
      `);
    }

    const sundayDigest = options.sundayDigestEnabled !== undefined
      ? (options.sundayDigestEnabled ? 1 : 0)
      : (options.enableReminders ? 1 : 0);

    expoDb.runSync(
      `UPDATE settings SET 
        global_target_pct = ?, 
        has_seeded_demo = ?, 
        has_onboarded = 1,
        per_class_reminder_enabled = ?,
        sunday_digest_enabled = ?,
        daily_reminder_enabled = ?
       WHERE id = 1`,
      [
        options.targetPct,
        options.loadSampleData ? 1 : 0,
        options.enableReminders ? 1 : 0,
        sundayDigest,
        options.enableReminders ? 1 : 0,
      ]
    );

    get().initialize();
    syncScheduledNotifications(
      get().settings,
      get().subjects,
      get().scheduleSlots,
      get().sessions,
      get().holidays
    );
  },

  resetOnboarding: () => {
    expoDb.runSync('UPDATE settings SET has_onboarded = 0 WHERE id = 1');
    set((state) => ({
      settings: {
        ...state.settings,
        hasOnboarded: false,
      },
    }));
  },

  restoreFromBackup: (payload: any): boolean => {
    try {
      // 1. Strict validation upfront before touching the database
      if (!validateBackupPayload(payload)) {
        return false;
      }

      // 2. Atomic transaction: deletes and inserts succeed together, or all roll back
      expoDb.withTransactionSync(() => {
        expoDb.execSync(`
          DELETE FROM sessions;
          DELETE FROM schedule_slots;
          DELETE FROM subjects;
          DELETE FROM holidays;
        `);

        // Restore subjects
        for (const sub of payload.subjects) {
          expoDb.runSync(
            `INSERT INTO subjects (id, name, code, color, target_pct, baseline_present, baseline_absent, start_date, end_date, archived_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sub.id,
              sub.name,
              sub.code || '',
              sub.color || '#1FB45A',
              sub.targetPct ?? null,
              sub.baselinePresent || 0,
              sub.baselineAbsent || 0,
              sub.startDate,
              sub.endDate || null,
              sub.archivedAt || null,
              sub.createdAt || new Date().toISOString(),
            ]
          );
        }

        // Restore slots
        if (Array.isArray(payload.scheduleSlots)) {
          for (const slot of payload.scheduleSlots) {
            expoDb.runSync(
              `INSERT INTO schedule_slots (id, subject_id, weekday, start_time, end_time, effective_from, effective_to)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                slot.id,
                slot.subjectId,
                slot.weekday,
                slot.startTime,
                slot.endTime,
                slot.effectiveFrom,
                slot.effectiveTo || null,
              ]
            );
          }
        }

        // Restore sessions
        if (Array.isArray(payload.sessions)) {
          for (const ses of payload.sessions) {
            expoDb.runSync(
              `INSERT INTO sessions (id, subject_id, slot_id, date, start_time, end_time, status, marked_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                ses.id,
                ses.subjectId,
                ses.slotId || null,
                ses.date,
                ses.startTime,
                ses.endTime,
                ses.status || null,
                ses.markedAt || null,
              ]
            );
          }
        }

        // Restore holidays
        if (Array.isArray(payload.holidays)) {
          for (const h of payload.holidays) {
            expoDb.runSync(
              'INSERT OR REPLACE INTO holidays (date, label) VALUES (?, ?)',
              [h.date, h.label || '']
            );
          }
        }

        // Restore settings if present
        if (payload.settings && typeof payload.settings === 'object') {
          const s = payload.settings;
          expoDb.runSync(
            `UPDATE settings SET
              global_target_pct = ?, theme = ?, primary_card_label = ?,
              daily_reminder_enabled = ?, daily_reminder_time = ?,
              per_class_reminder_enabled = ?, per_class_reminder_offset_minutes = ?,
              sunday_digest_enabled = ?, haptic_feedback_enabled = ?,
              has_seeded_demo = ?, has_onboarded = 1
             WHERE id = 1`,
            [
              s.globalTargetPct ?? 75.0,
              s.theme ?? 'system',
              s.primaryCardLabel ?? 'name',
              s.dailyReminderEnabled ? 1 : 0,
              s.dailyReminderTime || '18:00',
              s.perClassReminderEnabled ? 1 : 0,
              s.perClassReminderOffsetMinutes || 5,
              s.sundayDigestEnabled ? 1 : 0,
              s.hapticFeedbackEnabled !== undefined ? (s.hapticFeedbackEnabled ? 1 : 0) : 1,
              s.hasSeededDemo ? 1 : 0,
            ]
          );
        }
      });

      get().initialize();
      return true;
    } catch (e) {
      console.error('Failed to restore backup:', e);
      return false;
    }
  },

  resetToDemo: () => {
    seedDemoData(DEFAULT_DATE);
    get().initialize();
  },

  clearAllData: () => {
    expoDb.execSync(`
      DELETE FROM sessions;
      DELETE FROM schedule_slots;
      DELETE FROM subjects;
      DELETE FROM holidays;
    `);
    get().initialize();
  },

  getAllSubjectStats: () => {
    const { subjects, sessions, holidays, settings } = get();
    const holidaysSet = new Set(holidays.map((h) => h.date));
    return subjects
      .filter((s) => !s.archivedAt)
      .map((s) =>
        computeSubjectStats(s, sessions, holidaysSet, settings.globalTargetPct)
      );
  },

  getPooledStats: () => {
    const statsList = get().getAllSubjectStats();
    return computePooledStats(statsList, get().settings.globalTargetPct);
  },

  getSessionsForDate: (dateStr: string) => {
    const { sessions, scheduleSlots, subjects } = get();
    const activeSubjectsMap = new Map(
      subjects.filter((s) => !s.archivedAt).map((s) => [s.id, s])
    );
    const activeSubjectIds = new Set(activeSubjectsMap.keys());

    // Parse weekday (0 = Sun, 1 = Mon ... 6 = Sat)
    const [y, m, d] = dateStr.split('-').map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();

    // Find slots that apply for this date
    const slotsForDay = scheduleSlots.filter((slot) => {
      const subject = activeSubjectsMap.get(slot.subjectId);
      if (!subject) return false;
      return (
        slot.weekday === dayOfWeek &&
        isSlotEffectiveOnDate(slot, dateStr) &&
        isSubjectActiveOnDate(subject, dateStr)
      );
    });
    const activeSlotIdsForDay = new Set(slotsForDay.map((slot) => slot.id));

    // Existing sessions for date (excluding unmarked placeholders from retired/inactive slots)
    let daySessions = filterVisibleSessionsForDate(
      sessions.filter((s) => s.date === dateStr),
      activeSlotIdsForDay,
      activeSubjectIds
    );

    const newSessionsToInsert: Session[] = [];

    for (const slot of slotsForDay) {
      const exists = daySessions.some(
        (s) => s.slotId === slot.id && s.date === dateStr
      );
      if (!exists) {
        const newSession: Session = {
          id: generateUUID(),
          subjectId: slot.subjectId,
          slotId: slot.id,
          date: dateStr,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: null,
          markedAt: null,
        };
        newSessionsToInsert.push(newSession);
      }
    }

    if (newSessionsToInsert.length > 0) {
      // Idempotently persist newly generated sessions to SQLite
      for (const ses of newSessionsToInsert) {
        try {
          expoDb.runSync(
            `INSERT OR IGNORE INTO sessions (id, subject_id, slot_id, date, start_time, end_time, status, marked_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
            [
              ses.id,
              ses.subjectId,
              ses.slotId,
              ses.date,
              ses.startTime,
              ses.endTime,
            ]
          );
        } catch {}
      }

      const allUpdatedSessions = [...sessions, ...newSessionsToInsert];
      set({ sessions: allUpdatedSessions });
      daySessions = filterVisibleSessionsForDate(
        allUpdatedSessions.filter((s) => s.date === dateStr),
        activeSlotIdsForDay,
        activeSubjectIds
      );
    }

    return daySessions.sort((a, b) => a.startTime.localeCompare(b.startTime));
  },

  isDateHoliday: (dateStr: string) => {
    return get().holidays.some((h) => h.date === dateStr);
  },
}));
