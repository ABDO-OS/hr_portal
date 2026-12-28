import { useState } from "react";
import { leaveLabel } from "@/features/employee/leave-types";
import { MetricList } from "@/features/employee/reporting";
import { ImportedRecordCorrection } from "@/features/imports/components/ImportedRecordCorrection";
import type { HistoryEntry, ManualGroup, ManualSegment } from "@/features/leave/api/leave-api";
import { LeaveEntryForm } from "@/features/leave/components/LeaveEntryForm";
import { leaveError } from "@/features/leave/feedback";
import { useLeaveMutation, useManualLeaveGroup } from "@/features/leave/hooks/useHRLeave";
import { ConfirmDialog } from "@/shared/components/actions/ConfirmDialog";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatDateOnly, formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function recordPeriod(entry: Pick<ManualSegment, "period_precision" | "reporting_period" | "leave_year" | "start_date" | "end_date">) {
  if (entry.period_precision === "year") return `سنة ${formatYear(entry.leave_year)}`;
  if (entry.period_precision === "month") return formatReportingMonth(entry.reporting_period);
  return entry.start_date === entry.end_date ? formatDateOnly(entry.start_date)
    : `${formatDateOnly(entry.start_date)} – ${formatDateOnly(entry.end_date)}`;
}

const columns: DataColumn<ManualSegment>[] = [
  { id: "period", label: "الفترة", cell: recordPeriod },
  { id: "days", label: "أيام الإجازة", cell: (segment) => formatNumber(segment.leave_days) },
];

export function LeaveRecordDetails({ entry, onClose, onSaved }: {
  entry: HistoryEntry;
  onClose: () => void;
  onSaved: (notice: string) => void;
}) {
  const group = useManualLeaveGroup(entry);
  const cancel = useLeaveMutation();
  const [action, setAction] = useState<{ kind: "edit"; segments: ManualGroup } | { kind: "cancel" }>();
  const [correcting, setCorrecting] = useState(false);
  const employee = entry.snapshot.employee;

  async function cancelGroup() {
    if (await cancel.submit({ name: "leave_cancel_record", args: { p_entry_id: entry.id } })) {
      onSaved("تم إلغاء الإجازة وتحديث الأرصدة.");
    }
  }

  if (action?.kind === "cancel") return (
    <ConfirmDialog title="إلغاء الإجازة" confirmLabel="تأكيد إلغاء الإجازة"
      description={`سيُلغى السجل اليدوي بالكامل لـ ${employee.full_name}، بما في ذلك جميع أجزائه. سيظهر السجل في التاريخ كإجازة ملغاة.`}
      busy={cancel.isPending} onClose={() => { setAction(undefined); cancel.reset(); }}
      onConfirm={() => void cancelGroup()}
      error={cancel.error && <FeedbackState kind="error" title={leaveError(cancel.error, "leave_cancel_record")} />} />
  );
  if (action?.kind === "edit") {
    const first = action.segments[0];
    const last = action.segments.at(-1) ?? first;
    return (
      <LeaveEntryForm edit={{ id: entry.id, employee, draft: {
        type: entry.leave_type, start: first.start_date ?? "", end: last.end_date ?? "",
        // Reconstruct the original form input from the monthly segments, not the employee's balance.
        days: String(action.segments.reduce((sum, segment) => sum + segment.leave_days, 0)),
        notes: entry.notes ?? "",
      } }} onClose={() => setAction(undefined)} onSaved={() => onSaved("تم تعديل الإجازة وتحديث الأرصدة.")} />
    );
  }

  if (correcting && entry.source === "excel" && !entry.is_cancelled) return (
    <ImportedRecordCorrection type="leave" id={entry.id} onBack={() => setCorrecting(false)} onDone={onClose} />
  );

  return (
    <FormDialog title="تفاصيل سجل الإجازة"
      description={entry.source === "manual" ? "تظهر جميع أجزاء الإجازة اليدوية المرتبطة بالسجل." : "تفاصيل الفترة المستوردة."}
      dirty={false} busy={false} onClose={onClose}>{() => (
      <>
        <MetricList items={[
          { label: "الموظف", value: employee.full_name },
          { label: "كود الموظف", value: <bdi dir="ltr">{employee.employee_code}</bdi> },
          { label: "نوع الإجازة", value: leaveLabel(entry.leave_type) },
          { label: "المصدر", value: entry.source === "manual" ? "يدوي" : "مستورد" },
          { label: "الحالة", value: entry.is_cancelled ? "ملغاة" : "نشطة" },
        ]} />
        {entry.notes && <p className="whitespace-pre-wrap wrap-anywhere text-sm">{entry.notes}</p>}
        {entry.source === "manual" ? (
          <QueryContent result={group}>{(segments) => (
            <>
              <DataTable caption="أجزاء الإجازة" columns={columns} rows={segments} rowKey={(segment) => segment.id} />
              {!entry.is_cancelled && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setAction({ kind: "edit", segments })}>تعديل الإجازة</Button>
                  <Button variant="destructive" onClick={() => setAction({ kind: "cancel" })}>إلغاء الإجازة</Button>
                </div>
              )}
            </>
          )}</QueryContent>
        ) : <>
          <DataTable caption="الفترة المستوردة" columns={columns} rows={[entry]} rowKey={(row) => row.id} />
          {entry.source === "excel" && !entry.is_cancelled && (
            <div><Button variant="destructive" onClick={() => setCorrecting(true)}>إلغاء السجل المستورد</Button></div>
          )}
        </>}
      </>
    )}</FormDialog>
  );
}
