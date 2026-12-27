import type { readOvertimeHistory } from "@/features/employee/api/employee-api";
import { OvertimeTotalsView, sectionHeading, summarySurface } from "@/features/employee/components/EmployeeSummary";
import { HistoryPagination } from "@/features/employee/components/HistoryPagination";
import { PeriodFilter } from "@/features/employee/components/PeriodFilter";
import { QueryContent } from "@/features/employee/components/QueryContent";
import { useEmployeeProfile, useMonthlyOvertime, useOvertimeHistory, useYearlyOvertime } from "@/features/employee/hooks/useEmployeeData";
import { useEmployeeFilters } from "@/features/employee/hooks/useEmployeeFilters";
import { monthStart } from "@/features/employee/period";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { formatAmount, formatDateOnly, formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";

type OvertimeRow = Awaited<ReturnType<typeof readOvertimeHistory>>["rows"][number];

const columns: readonly DataColumn<OvertimeRow>[] = [
  { id: "date", label: "تاريخ العمل", cell: (row) => formatDateOnly(row.work_date) },
  { id: "hours", label: "الساعات المسجّلة", cell: (row) => formatNumber(row.hours) },
  { id: "rate", label: "سعر الساعة المطبّق", cell: (row) => formatAmount(row.applied_hourly_rate) },
  { id: "total", label: "المبلغ المحسوب", cell: (row) => row.has_unrated_hours && row.overtime_amount === null
    ? "لم يُحسب بعد"
    : formatAmount(row.overtime_amount) },
];

export default function OvertimePage() {
  const { year, month, page, setFilters } = useEmployeeFilters();
  const monthly = useMonthlyOvertime(year, month);
  const yearly = useYearlyOvertime(year);
  const history = useOvertimeHistory(year, month, page);
  const profile = useEmployeeProfile();
  const monthLabel = formatReportingMonth(monthStart(year, month));

  return (
    <div className="grid min-w-0 gap-5">
      <PeriodFilter year={year} month={month} onApply={(nextYear, nextMonth) => setFilters({
        year: nextYear, month: nextMonth ?? month,
      })} />
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <section className={summarySurface} aria-labelledby="overtime-month-title">
          <h2 id="overtime-month-title" className={`mb-3 ${sectionHeading}`}>{monthLabel}</h2>
          <QueryContent result={monthly}>{(data) => <OvertimeTotalsView data={data} />}</QueryContent>
        </section>
        <section className={summarySurface} aria-labelledby="overtime-year-title">
          <h2 id="overtime-year-title" className={`mb-3 ${sectionHeading}`}>ملخص سنة {formatYear(year)}</h2>
          <QueryContent result={yearly}>{(data) => <OvertimeTotalsView data={data} />}</QueryContent>
        </section>
      </div>
      <section className={`grid gap-2 ${summarySurface}`} aria-labelledby="overtime-rate-title">
        <h2 id="overtime-rate-title" className={sectionHeading}>سعر الساعة الحالي</h2>
        <QueryContent result={profile}>{(data) => (
          <p className="font-semibold">
            {data?.overtime_policies?.is_active ? formatAmount(data.overtime_policies.hourly_rate) : "لم يُحدّد سعر للساعة حالياً."}
          </p>
        )}</QueryContent>
      </section>
      <section className={`grid gap-4 ${summarySurface}`} aria-labelledby="overtime-history-title">
        <h2 id="overtime-history-title" className={sectionHeading}>السجل اليومي · {monthLabel}</h2>
        <QueryContent result={history}>{({ rows, hasNext }) => (
          <>
            <DataTable caption="سجل العمل الإضافي اليومي" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards />
            <HistoryPagination page={page} hasNext={hasNext} onPage={(next) => setFilters({ page: next })} />
          </>
        )}</QueryContent>
      </section>
    </div>
  );
}
