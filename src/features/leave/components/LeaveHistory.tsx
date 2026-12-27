import { useState } from "react";
import { leaveLabel } from "@/features/employee/leave-types";
import type { HistoryEntry } from "@/features/leave/api/leave-api";
import { LeaveRecordDetails, recordPeriod } from "@/features/leave/components/LeaveRecordDetails";
import { useLeaveHistory } from "@/features/leave/hooks/useHRLeave";
import type { HistoryFilters } from "@/features/leave/types";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

const columns: DataColumn<HistoryEntry>[] = [
  { id: "employee", label: "الموظف", cell: (row) => (
    <div className="grid gap-1">
      <strong className="wrap-anywhere">{row.snapshot.employee.full_name}</strong>
      <bdi dir="ltr" className="text-sm text-muted-foreground">{row.snapshot.employee.employee_code}</bdi>
    </div>
  ) },
  { id: "type", label: "نوع الإجازة", cell: (row) => leaveLabel(row.leave_type) },
  { id: "period", label: "الفترة", cell: recordPeriod },
  { id: "days", label: "الأيام", cell: (row) => formatNumber(row.leave_days) },
  { id: "source", label: "المصدر", cell: (row) => row.source === "manual" ? "يدوي" : "مستورد" },
  { id: "status", label: "الحالة", cell: (row) => <StatusBadge label={row.is_cancelled ? "ملغاة" : "نشطة"}
    tone={row.is_cancelled ? "neutral" : "positive"} /> },
];

export function LeaveHistory({ filters, page, onPage }: { filters: HistoryFilters; page: number; onPage: (page: number) => void }) {
  const result = useLeaveHistory(filters, page);
  const [record, setRecord] = useState<HistoryEntry>();
  const [notice, setNotice] = useState("");

  return (
    <>
      {notice && <FeedbackState kind="success" title={notice} />}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          <p className="text-sm text-muted-foreground">تظهر الإجازات الممتدة عبر أشهر في صف لكل شهر. تعرض التفاصيل الإجازة اليدوية كاملة.</p>
          <DataTable caption="سجل الإجازات" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards
            emptyMessage="لا توجد إجازات مطابقة للمرشحات." rowActions={(row) => (
              <Button variant="secondary" onClick={() => { setRecord(row); setNotice(""); }}>عرض التفاصيل</Button>
            )} />
          <Pagination page={page} hasNext={hasNext} onPage={onPage} />
        </>
      )}</QueryContent>
      {record && <LeaveRecordDetails entry={record} onClose={() => setRecord(undefined)} onSaved={(message) => {
        setRecord(undefined);
        setNotice(message);
      }} />}
    </>
  );
}
