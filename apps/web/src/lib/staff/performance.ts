import { getShiftDurationMinutes } from "./attendance";
import type { AttendanceRecord, StaffUserRecord } from "./types";

export interface StaffRoleSummary {
  role: string;
  count: number;
}

export interface StaffMemberSummary {
  id: string;
  name: string;
  role: string;
  sessions: number;
  minutes: number;
}

export interface StaffPerformanceSummary {
  total: number;
  active: number;
  roles: StaffRoleSummary[];
  members: StaffMemberSummary[];
}

/** Builds the staff summary from /reports/staff and /users/attendance records. */
export function summarizeStaffPerformance(
  staff: readonly StaffUserRecord[],
  attendance: readonly AttendanceRecord[],
  now: Date = new Date(),
): StaffPerformanceSummary {
  const roleCounts = new Map<string, number>();
  for (const member of staff) {
    const role = member.role?.name ?? "";
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }

  const members = staff.map((member) => {
    const records = attendance.filter((record) => record.userId === member.id);
    return {
      id: member.id,
      name: member.name,
      role: member.role?.name ?? "",
      sessions: records.length,
      minutes: records.reduce(
        (total, record) => total + getShiftDurationMinutes(record.clockIn, record.clockOut, now),
        0,
      ),
    };
  });

  members.sort((left, right) => right.minutes - left.minutes || left.name.localeCompare(right.name));

  return {
    total: staff.length,
    active: staff.filter((member) => member.active !== false).length,
    roles: [...roleCounts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .map(([role, count]) => ({ role, count })),
    members,
  };
}
