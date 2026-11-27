import { describe, expect, it } from "vitest";
import {
  findOpenAttendance,
  getShiftDurationMinutes,
  shiftDurationParts,
  splitDurationMinutes,
} from "@/lib/staff/attendance";
import type { AttendanceRecord } from "@/lib/staff/types";

const now = new Date("2026-11-21T12:00:00.000Z");

const records: AttendanceRecord[] = [
  {
    id: "a-1",
    userId: "u-1",
    clockIn: "2026-11-21T09:00:00.000Z",
    clockOut: "2026-11-21T11:15:00.000Z",
  },
  { id: "a-2", userId: "u-1", clockIn: "2026-11-21T11:30:00.000Z", clockOut: null },
  {
    id: "a-3",
    userId: "u-2",
    clockIn: "2026-11-21T10:00:00.000Z",
    clockOut: "2026-11-21T10:45:00.000Z",
  },
];

describe("attendance helpers", () => {
  it("computes completed and open shift durations", () => {
    expect(getShiftDurationMinutes(records[0].clockIn, records[0].clockOut, now)).toBe(135);
    expect(getShiftDurationMinutes(records[1].clockIn, records[1].clockOut, now)).toBe(30);
  });

  it("guards against invalid or reversed ranges", () => {
    expect(getShiftDurationMinutes("not-a-date", null, now)).toBe(0);
    expect(getShiftDurationMinutes("2026-11-21T13:00:00.000Z", "2026-11-21T12:00:00.000Z", now)).toBe(0);
  });

  it("formats durations as localized hour/minute parts", () => {
    expect(shiftDurationParts(records[0].clockIn, records[0].clockOut, now)).toEqual({
      hours: 2,
      minutes: 15,
    });
    expect(splitDurationMinutes(60)).toEqual({ hours: 1, minutes: 0 });
    expect(splitDurationMinutes(-10)).toEqual({ hours: 0, minutes: 0 });
  });

  it("finds the open shift for the requested user only", () => {
    expect(findOpenAttendance(records, "u-1")?.id).toBe("a-2");
    expect(findOpenAttendance(records, "u-2")).toBeUndefined();
  });
});
