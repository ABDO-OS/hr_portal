import { useState } from "react";
import type { EmployeeChoice } from "@/features/employees/types";
import type { OvertimeAssignee } from "@/features/overtime/api/overtime-api";
import OvertimeAssignmentForm from "@/features/overtime/components/OvertimeAssignmentForm";
import { useOvertimeAssignments } from "@/features/overtime/hooks/useHROvertime";
import type { AssignmentFilters } from "@/features/overtime/types";
import { ActionMenu } from "@/shared/components/actions/ActionMenu";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { formatAmount } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

const columns: DataColumn<OvertimeAssignee>[] = [
  { id: "employee", label: "الموظف", cell: (row) => <div className="grid gap-1">
    <strong className="wrap-anywhere">{row.full_name}</strong>
    <span className="text-sm text-muted-foreground"><bdi dir="ltr">{row.employee_code}</bdi>{!row.is_active && " · غير نشط"}</span>
  </div> },
  { id: "policy", label: "السياسة المعيّنة", cell: (row) => row.policy?.name ?? "بلا سياسة" },
  { id: "status", label: "حالة التعيين", cell: (row) => row.policy?.is_active
    ? <StatusBadge tone="positive" label="سياسة نشطة" />
    : <StatusBadge tone="warning" label={row.policy ? "سياسة غير نشطة" : "بلا سياسة نشطة"} /> },
  { id: "rate", label: "سعر الساعة الحالي", cell: (row) => row.policy?.is_active
    ? <bdi>{formatAmount(row.policy.hourly_rate)}</bdi> : "لم يُحدد سعر" },
];

export function OvertimeAssignments({ filters, page, onPage, onSummary }: {
  filters: AssignmentFilters;
  page: number;
  onPage: (page: number) => void;
  onSummary: (employee: string) => void;
}) {
  const result = useOvertimeAssignments(filters, page);
  const [editing, setEditing] = useState<{ employee?: EmployeeChoice }>();
  const [saved, setSaved] = useState(false);
  function open(employee?: EmployeeChoice) {
    setSaved(false);
    setEditing({ employee });
  }

  return (
    <>
      <div><Button onClick={() => open()}>تعيين لمجموعة موظفين</Button></div>
      {saved && <FeedbackState kind="success" title="تم تحديث تعيين سياسة العمل الإضافي." />}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          <DataTable caption="تعيين أسعار الساعات" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards
            emptyMessage="لا يوجد موظفون مطابقون للمرشحات." rowActions={(row) => (
              <ActionMenu label={`إجراءات ${row.full_name}`}>{(close) => (
                <>
                  {row.is_active && <Button variant="ghost" onClick={() => { close(); open(row); }}>
                    {row.policy ? "تغيير التعيين" : "تعيين سياسة"}
                  </Button>}
                  <Button variant="ghost" onClick={() => { close(); onSummary(row.id); }}>عرض الملخص</Button>
                </>
              )}</ActionMenu>
            )} />
          <Pagination page={page} hasNext={hasNext} onPage={onPage} label="صفحات تعيين السياسات" />
        </>
      )}</QueryContent>
      {editing && <OvertimeAssignmentForm employee={editing.employee} onClose={() => setEditing(undefined)} onSaved={() => {
        setEditing(undefined);
        setSaved(true);
      }} />}
    </>
  );
}
