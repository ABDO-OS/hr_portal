import { useState } from "react";
import { MetricList, monthStart, summarySurface } from "@/features/employee/reporting";
import { EmployeeSelector } from "@/features/employees/components/EmployeeSelector";
import { useEmployeeChoice } from "@/features/employees/hooks/useHREmployeeQueries";
import type { OvertimeTotals } from "@/features/overtime/api/overtime-api";
import { useOvertimeSummaries } from "@/features/overtime/hooks/useHROvertime";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatAmount, formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

function Totals({ title, data }: { title: string; data: OvertimeTotals }) {
  return (
    <section className={`${summarySurface} grid gap-4`} aria-label={title}>
      <h2 className="text-lg font-bold">{title}</h2>
      <MetricList items={[
        { label: "عدد السجلات", value: formatNumber(data ? data.entry_count : 0) },
        { label: "إجمالي الساعات", value: formatNumber(data ? data.total_hours : 0) },
        { label: "ساعات دون سعر", value: formatNumber(data ? data.unrated_hours : 0) },
        { label: "المبلغ المحسوب", value: formatAmount(data ? data.known_overtime_amount : 0) },
        { label: "إجمالي المبلغ", value: data?.has_unrated_hours
          ? <span className="text-warning">غير مكتمل</span> : formatAmount(data ? data.total_overtime_amount : 0) },
      ]} />
      {data?.has_unrated_hours && <p className="text-sm text-warning">
        تتضمن الفترة ساعات بأسعار تاريخية غير معروفة. يعرض المبلغ المحسوب الجزء المتاح فقط.
      </p>}
    </section>
  );
}

export function OvertimeSummary({ id, year, month, onEmployee }: {
  id: string | null;
  year: number;
  month: number;
  onEmployee: (id: string | null) => void;
}) {
  const employee = useEmployeeChoice(id ?? "");
  const totals = useOvertimeSummaries(employee.data ? id : null, year, month);
  const [choosing, setChoosing] = useState(false);
  const picker = (
    <section id="overtime-summary-picker" className={`${summarySurface} grid gap-3`} aria-label="اختيار موظف للملخص">
      <EmployeeSelector selected={employee.data ? [employee.data] : []} onChange={(people) => {
        onEmployee(people[0]?.id ?? null);
        setChoosing(false);
      }} limit={1} includeInactive />
    </section>
  );

  return (
    <>
      {!id && picker}
      {id && <QueryContent result={employee}>{(person) => person ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="min-w-0 text-lg font-bold wrap-anywhere">{person.full_name} <bdi dir="ltr">{person.employee_code}</bdi></h2>
            <Button variant="secondary" aria-expanded={choosing} aria-controls={choosing ? "overtime-summary-picker" : undefined}
              onClick={() => setChoosing(!choosing)}>
              {choosing ? "إخفاء اختيار الموظف" : "تغيير الموظف"}
            </Button>
          </div>
          {choosing && picker}
          <QueryContent result={totals}>{(data) => (
            <div className="grid min-w-0 gap-4 lg:grid-cols-2">
              <Totals title={formatReportingMonth(monthStart(year, month))} data={data.month} />
              <Totals title={`ملخص سنة ${formatYear(year)}`} data={data.year} />
            </div>
          )}</QueryContent>
        </>
      ) : <><FeedbackState kind="empty" title="تعذّر العثور على الموظف." />{picker}</>}</QueryContent>}
    </>
  );
}
