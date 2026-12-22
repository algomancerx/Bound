let BoundWidgetsNative: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const expoModules = typeof require !== 'undefined' ? require('expo-modules-core') : null;
  if (expoModules && typeof expoModules.requireNativeModule === 'function') {
    BoundWidgetsNative = expoModules.requireNativeModule('BoundWidgets');
  }
} catch {
  // Graceful fallback if native module is not yet compiled into client or in test runner
}

export interface BoundWidgetSessionItem {
  sessionId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectColor: string;
  subjectCategory?: string;
  startTime: string;
  endTime: string;
  status: 'present' | 'absent' | 'cancelled' | null;
  percentage: number;
  statusColor: string;
  statusLabel: string;
}

export interface BoundWidgetSubjectItem {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectColor: string;
  subjectCategory?: string;
  attended: number;
  absent: number;
  totalHeld: number;
  percentage: number;
  effectiveTarget: number;
  tier: 'safe' | 'warning' | 'danger' | 'neutral';
  statusLabel: string;
}

export interface BoundWidgetDaySnapshot {
  formattedDate: string;
  isHoliday: boolean;
  holidayLabel?: string | null;
  sessions: BoundWidgetSessionItem[];
}

export interface BoundWidgetSnapshot {
  isPro: boolean;
  date: string;
  formattedDate: string;
  unmarkedCount: number;
  totalSessions: number;
  isHoliday: boolean;
  holidayLabel?: string | null;
  overallPercentage: number;
  overallStatus: 'safe' | 'close' | 'below';
  targetPercentage: number;
  sessions: BoundWidgetSessionItem[];
  subjects: BoundWidgetSubjectItem[];
  days?: Record<string, BoundWidgetDaySnapshot>;
}

export function updateWidgetSnapshot(snapshot: BoundWidgetSnapshot): boolean {
  if (!BoundWidgetsNative) return false;
  try {
    return Boolean(BoundWidgetsNative.updateSnapshot(JSON.stringify(snapshot)));
  } catch (err) {
    console.warn('[BoundWidgets] Failed to update snapshot:', err);
    return false;
  }
}

export function setWidgetProStatus(isPro: boolean): boolean {
  if (!BoundWidgetsNative) return false;
  try {
    return Boolean(BoundWidgetsNative.setEntitlementStatus(isPro));
  } catch (err) {
    console.warn('[BoundWidgets] Failed to set Pro status:', err);
    return false;
  }
}

export function getWidgetProStatus(): boolean {
  if (!BoundWidgetsNative) return false;
  try {
    const val = BoundWidgetsNative.getEntitlementStatus();
    return typeof val === 'boolean' ? val : false;
  } catch {
    return false;
  }
}

export async function requestWidgetUpdate(): Promise<boolean> {
  if (!BoundWidgetsNative) return false;
  try {
    return await BoundWidgetsNative.requestWidgetUpdate();
  } catch {
    return false;
  }
}

export async function pinSubjectWidget(subjectId: string = 'auto'): Promise<boolean> {
  if (!BoundWidgetsNative || typeof BoundWidgetsNative.pinSubjectWidget !== 'function') {
    return false;
  }
  try {
    return Boolean(await BoundWidgetsNative.pinSubjectWidget(subjectId));
  } catch (err) {
    console.warn('[BoundWidgets] Failed to pin subject widget:', err);
    return false;
  }
}

export interface PendingWidgetAction {
  sessionId: string;
  status: 'present' | 'absent' | 'cancelled' | null;
  markedAt: string | null;
}

export interface WidgetDiagnosticError {
  message: string;
  timestamp: string;
}

export function getLastWidgetError(): WidgetDiagnosticError | null {
  if (!BoundWidgetsNative || typeof BoundWidgetsNative.getLastWidgetError !== 'function') {
    return null;
  }
  try {
    const raw = BoundWidgetsNative.getLastWidgetError();
    if (typeof raw !== 'string' || !raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.message === 'string') {
      return {
        message: parsed.message,
        timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLastWidgetError(): boolean {
  if (!BoundWidgetsNative || typeof BoundWidgetsNative.clearLastWidgetError !== 'function') {
    return false;
  }
  try {
    return Boolean(BoundWidgetsNative.clearLastWidgetError());
  } catch {
    return false;
  }
}

export function copyWidgetDiagnosticText(text: string): boolean {
  if (!BoundWidgetsNative || typeof BoundWidgetsNative.copyTextToClipboard !== 'function') {
    return false;
  }
  try {
    return Boolean(BoundWidgetsNative.copyTextToClipboard(text));
  } catch {
    return false;
  }
}

export function consumePendingWidgetActions(): PendingWidgetAction[] {
  if (!BoundWidgetsNative || typeof BoundWidgetsNative.consumePendingActions !== 'function') {
    return [];
  }
  try {
    const raw = BoundWidgetsNative.consumePendingActions();
    if (typeof raw !== 'string' || !raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[BoundWidgets] Failed to consume pending widget actions:', err);
    return [];
  }
}