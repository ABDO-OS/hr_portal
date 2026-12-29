import { useState } from "react";
import { leaveLabel, leaveLabels, nonDeductibleFields } from "@/features/employee/leave-types";
import { MetricList } from "@/features/employee/reporting";
import type { EmployeeBalance } from "@/features/leave/api/leave-api";
import { useLeaveUsage } from "@/features/leave/hooks/useHRLeave";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { DataTable } from "@/shared/components/display/DataTable";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function LeaveBalanceDetails({ employee, year, onClose }: { employee: EmployeeBalance; year: number; onClose: () => void }) {
  const [showUsage, setShowUsage] = useState(false);
  const balance = employee.balance[0];
  const snapshot = employee.snapshot[0];
  return (
    <FormDialog title="تفاصيل رصيد الإجازات" description={`${employee.full_name} · ${formatYear(year)}`}
      dirty={false} busy={false} onClose={onClose}>{() => (
      <>
        <MetricList items={[
          { label: "السياسة المعيّنة", value: snapshot?.policy?.name },
          { label: "الاستحقاق السنوي", value: formatNumber(balance?.entitled_days) },
          { label: "الرصيد المرحّل", value: formatNumber(snapshot?.carried_forward_days) },
          { label: "الأيام المتاحة", value: formatNumber(balance?.available_days) },
          { label: "الأيام المسوّاة", value: formatNumber(snapshot?.settled_days) },
          { label: "الأيام المتبقية", value: formatNumber(balance?.remaining_days) },
        ]} />
        <h3 className="font-bold">الإجازات المخصومة من الرصيد</h3>
        <MetricList items={[
          { label: leaveLabels.annual, value: formatNumber(balance?.annual_used_days) },
          { label: leaveLabels.casual, value: formatNumber(balance?.casual_used_days) },
        ]} />
        <h3 className="font-bold">الإجازات التي لا تُخصم من الرصيد</h3>
        <MetricList items={Object.entries(nonDeductibleFields).map(([type, field]) => ({
          label: leaveLabel(type), value: formatNumber(balance?.[field]),
        }))} />
        <div><Button variant="secondary" aria-expanded={showUsage} onClick={() => setShowUsage(!showUsage)}>
          {showUsage ? "إخفاء الاستخدام حسب الفترة" : "عرض الاستخدام حسب الفترة"}
        </Button></div>
        {showUsage && <LeaveUsage employeeId={employee.id} year={year} />}
      </>
    )}</FormDialog>
  );
}

export function LeaveUsage({ employeeId, year }: { employeeId: string; year: number }) {
  const usage = useLeaveUsage(employeeId, year);
  return <QueryContent result={usage}>{(rows) => (
    <DataTable caption="الاستخدام النشط حسب الفترة" rows={rows} rowKey={(row) => `${row.period_kind}-${row.reporting_period}-${row.leave_type}`}
      columns={[
        { id: "period", label: "الفترة", cell: (row) => row.period_kind === "year" ? `سنة ${formatYear(year)}` : formatReportingMonth(row.reporting_period) },
        { id: "type", label: "نوع الإجازة", cell: (row) => leaveLabel(row.leave_type) },
        { id: "days", label: "الأيام", cell: (row) => formatNumber(row.leave_days) },
      ]} />
  )}</QueryContent>;
}
