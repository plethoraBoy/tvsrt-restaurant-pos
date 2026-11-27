"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { useTranslations } from "next-intl";
import api from "@/lib/api";
import { useDateTime, useTime } from "@/lib/format";
import { findOpenAttendance, shiftDurationParts } from "@/lib/staff/attendance";
import type { AttendanceRecord } from "@/lib/staff/types";

interface Props {
  userId: string | undefined;
  records: AttendanceRecord[];
}

export default function AttendancePanel({ userId, records }: Props) {
  const t = useTranslations();
  const formatDateTime = useDateTime();
  const formatTime = useTime();
  const queryClient = useQueryClient();
  const openShift = userId ? findOpenAttendance(records, userId) : undefined;
  const mine = records.filter((record) => record.userId === userId).slice(0, 5);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["attendance"] });

  const clockIn = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Missing current user");
      return (await api.post<AttendanceRecord>("/users/attendance/clock-in", { userId })).data;
    },
    onSuccess: invalidate,
  });

  const clockOut = useMutation({
    mutationFn: async (attendanceId: string) =>
      (await api.post<AttendanceRecord>(`/users/attendance/${attendanceId}/clock-out`)).data,
    onSuccess: invalidate,
  });

  const pending = clockIn.isPending || clockOut.isPending;

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="section-title">{t("staff.sections.attendance")}</h2>
      </div>
      <div className="panel-body space-y-3">
        {!userId && <p className="muted text-sm">{t("staff.attendance.notSignedIn")}</p>}

        {userId && openShift && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="success">{t("staff.attendance.onShift")}</Badge>
              <span className="tabular-nums">
                {t("staff.attendance.clockedIn", { time: formatTime(openShift.clockIn) })}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => clockOut.mutate(openShift.id)}
            >
              {t("staff.fields.clockOut")}
            </Button>
          </div>
        )}

        {userId && !openShift && (
          <Button
            type="button"
            disabled={pending}
            onClick={() => clockIn.mutate()}
          >
            {t("staff.fields.clockIn")}
          </Button>
        )}

        {(clockIn.isError || clockOut.isError) && (
          <Alert role="alert" tone="danger" title={t("staff.attendance.error")} className="px-3 py-2" />
        )}

        {mine.length > 0 && (
          <DataTable<AttendanceRecord>
            data={mine}
            columns={
              [
                {
                  id: "date",
                  header: t("common.labels.date"),
                  cell: (record) => (
                    <span className="tabular-nums">{formatDateTime(record.clockIn)}</span>
                  ),
                  value: (record) => record.clockIn,
                  sortable: true,
                },
                {
                  id: "shift",
                  header: t("staff.fields.shift"),
                  cell: (record) => (
                    <span className="tabular-nums">
                      {t(
                        "staff.attendance.duration",
                        shiftDurationParts(record.clockIn, record.clockOut)
                      )}
                    </span>
                  ),
                  align: "right",
                },
              ] satisfies DataTableColumn<AttendanceRecord>[]
            }
            getRowId={(record) => record.id}
            ariaLabel={t("staff.sections.attendance")}
            emptyLabel={t("common.states.empty")}
            search={false}
          />
        )}
      </div>
    </section>
  );
}
