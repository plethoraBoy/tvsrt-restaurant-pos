import { describe, expect, it } from "vitest";
import { summarizeStaffPerformance } from "@/lib/staff/performance";
import type { AttendanceRecord, StaffUserRecord } from "@/lib/staff/types";

const staff: StaffUserRecord[] = [
  { id: "u-1", name: "Ana", email: "ana@example.com", role: { id: "r-1", name: "Waiter" }, active: true },
  { id: "u-2", name: "Ben", email: "ben@example.com", role: { id: "r-1", name: "Waiter" }, active: false },
  { id: "u-3", name: "Cy", email: "cy@example.com", role: { id: "r-2", name: "Chef" }, active: true },
];

const attendance: AttendanceRecord[] = [
  {
    id: "a-1",
    userId: "u-1",
    clockIn: "2026-11-21T09:00:00.000Z",
    clockOut: "2026-11-21T11:00:00.000Z",
  },
  {
    id: "a-2",
    userId: "u-3",
    clockIn: "2026-11-21T10:00:00.000Z",
    clockOut: "2026-11-21T12:00:00.000Z",
  },
  { id: "a-3", userId: "u-3", clockIn: "2026-11-21T12:00:00.000Z", clockOut: null },
];

describe("staff performance summary", () => {
  it("summarizes headcount, roles and logged attendance minutes", () => {
    const summary = summarizeStaffPerformance(staff, attendance, new Date("2026-11-21T12:30:00.000Z"));

    expect(summary.total).toBe(3);
    expect(summary.active).toBe(2);
    expect(summary.roles).toEqual([
      { role: "Waiter", count: 2 },
      { role: "Chef", count: 1 },
    ]);
    expect(summary.members.map((member) => member.id)).toEqual(["u-3", "u-1", "u-2"]);
    expect(summary.members[0]).toMatchObject({ sessions: 2, minutes: 150 });
    expect(summary.members[1]).toMatchObject({ sessions: 1, minutes: 120 });
    expect(summary.members[2]).toMatchObject({ sessions: 0, minutes: 0 });
  });

  it("handles empty inputs", () => {
    expect(summarizeStaffPerformance([], [])).toEqual({
      total: 0,
      active: 0,
      roles: [],
      members: [],
    });
  });
});
