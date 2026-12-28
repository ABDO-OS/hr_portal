import { useState } from "react";
import { MetricList } from "@/features/employee/reporting";
import { ImportedRecordCorrection } from "@/features/imports/components/ImportedRecordCorrection";
import type { OvertimeRecord } from "@/features/overtime/api/overtime-api";
import { OvertimeEntryForm } from "@/features/overtime/components/OvertimeEntryForm";
import { overtimeError } from "@/features/overtime/feedback";
import { useOvertimeMutation, useOvertimeRecords } from "@/features/overtime/hooks/useHROvertime";
import type { OvertimeHistoryFilters } from "@/features/overtime/types";
import { ConfirmDialog } from "@/shared/components/actions/ConfirmDialog";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { formatAmount, formatDateOnly, formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

function historicalAmount(row: OvertimeRecord) {
  if (row.is_cancelled) return "خارج الإجماليات";
  return row.amount === null ? "غير محسوب" : formatAmount(row.amount);
}

function historicalRate(row: OvertimeRecord) {
  return row.applied_hourly_rate === null ? "سعر غير معروف" : formatAmount(row.applied_hourly_rate);
}

const columns: DataColumn<OvertimeRecord>[] = [
  { id: "employee", label: "الموظف", cell: ({ employee }) => <div className="grid gap-1">
    <strong className="wrap-anywhere">{employee.full_name}</strong>
    <span className="text-sm text-muted-foreground"><bdi dir="ltr">{employee.employee_code}</bdi></span>
  </div> },
  { id: "date", label: "تاريخ العمل", cell: (row) => formatDateOnly(row.work_date) },
  { id: "hours", label: "الساعات", cell: (row) => formatNumber(row.hours) },
  { id: "rate", label: "سعر الساعة المطبق", cell: historicalRate },
  { id: "amount", label: "المبلغ المحسوب", cell: historicalAmount },
  { id: "source", label: "المصدر", cell: (row) => row.source === "manual" ? "يدوي" : "مستورد" },
  { id: "status", label: "الحالة", cell: (row) => <StatusBadge label={row.is_cancelled ? "ملغى" : "نشط"}
    tone={row.is_cancelled ? "neutral" : "positive"} /> },
];

export function OvertimeHistory({ filters, page, onPage, onSummary }: {
  filters: OvertimeHistoryFilters;
  page: number;
  onPage: (page: number) => void;
  onSummary: (id: string) => void;
}) {
  const result = useOvertimeRecords(filters, page);
  const [details, setDetails] = useState<OvertimeRecord>();
  const [notice, setNotice] = useState("");
  return (
    <>
      {notice && <FeedbackState kind="success" title={notice} />}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          <DataTable caption="سجل العمل الإضافي" rows={rows} columns={columns} rowKey={(row) => row.id} mobileCards
            emptyMessage="لا توجد سجلات مطابقة للمرشحات." rowActions={(row) => (
              <Button variant="secondary" onClick={() => { setNotice(""); setDetails(row); }}>عرض التفاصيل</Button>
            )} />
          <Pagination page={page} hasNext={hasNext} onPage={onPage} />
        </>
      )}</QueryContent>
      {details && <OvertimeRecordDetails record={details} onClose={() => setDetails(undefined)} onSummary={() => {
        setDetails(undefined);
        onSummary(details.employee_id);
      }} onSaved={(message) => { setDetails(undefined); setNotice(message); }} />}
    </>
  );
}

function OvertimeRecordDetails({ record, onClose, onSummary, onSaved }: {
  record: OvertimeRecord;
  onClose: () => void;
  onSummary: () => void;
  onSaved: (message: string) => void;
}) {
  const [action, setAction] = useState<"edit" | "cancel" | "correct">();
  const mutation = useOvertimeMutation();
  const editable = record.source === "manual" && !record.is_cancelled;

  if (action === "edit" && editable) return <OvertimeEntryForm entry={record} onClose={() => setAction(undefined)}
    onSaved={() => onSaved("تم تعديل السجل وتحديث الملخصات.")} />;
  if (action === "cancel" && editable) return (
    <ConfirmDialog title="إلغاء سجل العمل الإضافي" confirmLabel="تأكيد إلغاء السجل"
      description={`سيُستبعد سجل ${record.employee.full_name} بتاريخ ${formatDateOnly(record.work_date)} من الإجماليات النشطة، ويظل محفوظًا في السجل.`}
      busy={mutation.isPending} error={mutation.error && <FeedbackState kind="error" title={overtimeError(mutation.error, "overtime_cancel_record")} />}
      onClose={() => { mutation.reset(); setAction(undefined); }} onConfirm={() => {
        void mutation.submit({ name: "overtime_cancel_record", args: { p_entry_id: record.id } }).then((saved) => {
          if (saved) onSaved("تم إلغاء السجل وتحديث الملخصات.");
        });
      }} />
  );

  if (action === "correct" && record.source === "excel" && !record.is_cancelled) return (
    <ImportedRecordCorrection type="overtime" id={record.id} onBack={() => setAction(undefined)} onDone={onClose} />
  );

  return (
    <FormDialog title="تفاصيل سجل العمل الإضافي" description={record.employee.full_name} dirty={false} busy={false} onClose={onClose}>{() => (
      <>
        <MetricList items={[
          { label: "كود الموظف", value: <bdi dir="ltr">{record.employee.employee_code}</bdi> },
          { label: "تاريخ العمل", value: formatDateOnly(record.work_date) },
          { label: "الساعات", value: formatNumber(record.hours) },
          { label: "سعر الساعة المطبق", value: historicalRate(record) },
          { label: "المبلغ المحسوب", value: historicalAmount(record) },
          { label: "المصدر", value: record.source === "manual" ? "يدوي" : "مستورد" },
          { label: "الحالة", value: record.is_cancelled ? "ملغى" : "نشط" },
        ]} />
        {record.notes && <p className="whitespace-pre-wrap wrap-anywhere text-sm">{record.notes}</p>}
        <div className="flex flex-wrap gap-2">
          {editable && <>
            <Button variant="secondary" onClick={() => setAction("edit")}>تعديل السجل</Button>
            <Button variant="destructive" onClick={() => setAction("cancel")}>إلغاء السجل</Button>
          </>}
          {record.source === "excel" && !record.is_cancelled && (
            <Button variant="destructive" onClick={() => setAction("correct")}>إلغاء السجل المستورد</Button>
          )}
          <Button variant="secondary" onClick={onSummary}>عرض ملخص الموظف</Button>
        </div>
      </>
    )}</FormDialog>
  );
}
