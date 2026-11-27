export interface RoleRecord {
  id: string;
  name: string;
}

export interface BranchRecord {
  id: string;
  name: string;
}

export interface StaffUserRecord {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  role?: RoleRecord | null;
  branch?: BranchRecord | null;
  roleId?: string;
  branchId?: string | null;
  active?: boolean;
  monthlySalary?: number | string | null;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  clockIn: string;
  clockOut: string | null;
  date?: string;
}
