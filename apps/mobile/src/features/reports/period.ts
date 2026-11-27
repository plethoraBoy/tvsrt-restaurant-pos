/** Local-day boundaries used by the Reports screen's "Today" filter. */

export interface ReportPeriod {
  from: string;
  to: string;
}

export function todayRange(now: Date = new Date()): ReportPeriod {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}
