import type { AttendanceRecord } from "./types";

/** Elapsed minutes for a shift; an open shift runs until `now`. Invalid or reversed ranges yield 0. */
export function getShiftDurationMinutes(
  clockIn: string,
  clockOut: string | null | undefined,
  now: Date = new Date(),
): number {
  const start = new Date(clockIn).getTime();
  const end = clockOut ? new Date(clockOut).getTime() : now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.floor((end - start) / 60_000);
}

/** Values are passed to next-intl so the unit labels stay localized. */
export function splitDurationMinutes(totalMinutes: number): { hours: number; minutes: number } {
  const total = Number.isFinite(totalMinutes) && totalMinutes > 0 ? Math.floor(totalMinutes) : 0;
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

export function shiftDurationParts(
  clockIn: string,
  clockOut: string | null | undefined,
  now: Date = new Date(),
): { hours: number; minutes: number } {
  return splitDurationMinutes(getShiftDurationMinutes(clockIn, clockOut, now));
}

export function findOpenAttendance(
  records: readonly AttendanceRecord[],
  userId: string,
): AttendanceRecord | undefined {
  return records.find((record) => record.userId === userId && !record.clockOut);
}
