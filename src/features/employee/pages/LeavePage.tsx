import { useState } from "react";
import type { readLeaveHistory, readLeaveUsage } from "@/features/employee/api/employee-api";
import { LeaveBalance, MetricList, sectionHeading, summarySurface } from "@/features/employee/components/EmployeeSummary";
import { HistoryPagination } from "@/features/employee/components/HistoryPagination";
import { months, PeriodFilter } from "@/features/employee/components/PeriodFilter";
import { QueryContent } from "@/features/employee/components/QueryContent";
import { useLeaveBalance, useLeaveHistory, useLeaveUsage } from "@/features/employee/hooks/useEmployeeData";
import { useEmployeeFilters } from "@/features/employee/hooks/useEmployeeFilters";
import { leaveLabel, leaveLabels, nonDeductibleFields, type LeaveFilters } from "@/features/employee/leave-types";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FormField } from "@/shared/components/forms/FormField";
import { messages } from "@/shared/config/messages";
import { formatDateOnly, formatMonth, formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

type LeaveRow = Awaited<ReturnType<typeof readLeaveHistory>>["rows"][number];
type UsageRow = NonNullable<Awaited<ReturnType<typeof readLeaveUsage>>>[number];

function dateRange(start: string | null, end: string | null) {
  if (!start || !end) return messages.unavailable;
  return start === end ? formatDateOnly(start) : `${formatDateOnly(start)} – ${formatDateOnly(end)}`;
}

function leavePeriod(row: LeaveRow) {
  switch (row.period_precision) {
    case "date_range":
      return { label: "بتواريخ محددة", when: dateRange(row.start_date, row.end_date) };
    case "month":
      return { label: "سجل شهري", when: formatReportingMonth(row.reporting_period) };
    case "year":
      return { label: "سجل سنوي", when: formatYear(row.leave_year) };
    default:
      return { label: messages.unavailable, when: messages.unavailable };
  }
}

const columns: readonly DataColumn<LeaveRow>[] = [
  { id: "type", label: "نوع الإجازة", cell: (row) => leaveLabel(row.leave_type) },
  { id: "period", label: "الفترة", cell: (row) => {
    const period = leavePeriod(row);
    return <div><p>{period.when}</p><p className="text-xs text-muted-foreground">{period.label}</p></div>;
  } },
  { id: "days", label: "عدد الأيام", cell: (row) => formatNumber(row.leave_days) },
];

const usageColumns: readonly DataColumn<UsageRow>[] = [
  { id: "type", label: "نوع الإجازة", cell: (row) => leaveLabel(row.leave_type) },
  { id: "period", label: "الفترة", cell: (row) => {
    if (row.period_kind === "month") return formatReportingMonth(row.reporting_period);
    if (row.period_kind === "year" && row.leave_year !== null) return `سنة ${formatYear(row.leave_year)}`;
    return messages.unavailable;
  } },
  { id: "days", label: "أيام الإجازة", cell: (row) => formatNumber(row.leave_days) },
  { id: "entries", label: "عدد السجلات", cell: (row) => formatNumber(row.entry_count) },
];

function UsageDetails({ filters }: { filters: LeaveFilters }) {
  const [expanded, setExpanded] = useState(false);
  const usage = useLeaveUsage(filters, expanded);
  return (
    <details className={summarySurface} onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer font-bold">ملخص الاستخدام حسب الفترة</summary>
      {expanded && <QueryContent result={usage}>{(rows) => rows ? (
        <DataTable caption="ملخص استخدام الإجازات" rows={rows} columns={usageColumns}
          rowKey={(row) => `${row.period_kind}:${row.reporting_period}:${row.leave_type}`} mobileCards />
      ) : <FeedbackState kind="empty" />}</QueryContent>}
    </details>
  );
}

export default function LeavePage() {
  const { year, page, leaveFilters, setFilters } = useEmployeeFilters();
  const balance = useLeaveBalance(year);
  const history = useLeaveHistory(leaveFilters, page);

  return (
    <div className="grid min-w-0 gap-5">
      <PeriodFilter year={year} onApply={(nextYear) => setFilters({ year: nextYear })} />
      <QueryContent result={balance}>{(data) => data ? (
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <section className={summarySurface} aria-labelledby="leave-balance-title">
            <h2 id="leave-balance-title" className={`mb-3 ${sectionHeading}`}>رصيد سنة {formatYear(year)}</h2>
            <LeaveBalance data={data} detailed />
          </section>
          <section className={summarySurface} aria-labelledby="non-deductible-title">
            <h2 id="non-deductible-title" className={`mb-3 ${sectionHeading}`}>إجازات لا تُخصم من الرصيد</h2>
            <MetricList items={[
              ...Object.entries(nonDeductibleFields).map(([type, field]) => ({
                label: leaveLabel(type), value: formatNumber(data[field]),
              })),
              { label: "إجمالي الأيام غير المخصومة", value: formatNumber(data.non_deductible_days) },
            ]} />
          </section>
        </div>
      ) : <FeedbackState kind="empty" title="لم يتم تحديد رصيد الإجازات لهذه السنة." />}</QueryContent>

      <section className={`grid gap-4 ${summarySurface}`} aria-labelledby="leave-history-title">
        <h2 id="leave-history-title" className={sectionHeading}>سجل الإجازات · {formatYear(year)}</h2>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <FormField label="نوع الإجازة">
            {(field) => (
              <Select value={leaveFilters.type ?? "all"} onValueChange={(type) => setFilters({ type: type === "all" ? null : type })}>
                <SelectTrigger {...field}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الأنواع</SelectItem>
                  {Object.entries(leaveLabels).map(([type, label]) => (
                    <SelectItem key={type} value={type}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormField label="فترة السجل">
            {(field) => (
              <Select value={String(leaveFilters.period)} onValueChange={(period) => setFilters({ period: period === "all" ? null : period })}>
                <SelectTrigger {...field}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الفترات</SelectItem>
                  <SelectItem value="year">السجلات السنوية</SelectItem>
                  {months.map((month) => <SelectItem key={month} value={String(month)}>{formatMonth(month)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </FormField>
        </div>
        <QueryContent result={history}>{({ rows, hasNext }) => (
          <>
            <DataTable caption="سجل الإجازات" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards />
            <HistoryPagination page={page} hasNext={hasNext} onPage={(next) => setFilters({ page: next })} />
          </>
        )}</QueryContent>
      </section>
      <UsageDetails filters={leaveFilters} />
    </div>
  );
}
