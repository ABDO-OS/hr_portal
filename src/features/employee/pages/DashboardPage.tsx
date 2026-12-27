import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { LeaveBalance, OvertimeTotalsView, sectionHeading, summarySurface } from "@/features/employee/components/EmployeeSummary";
import { PeriodFilter } from "@/features/employee/components/PeriodFilter";
import { QueryContent } from "@/features/employee/components/QueryContent";
import { useDashboard } from "@/features/employee/hooks/useEmployeeData";
import { useEmployeeFilters } from "@/features/employee/hooks/useEmployeeFilters";
import { monthStart } from "@/features/employee/period";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { messages } from "@/shared/config/messages";
import { formatReportingMonth, formatYear } from "@/shared/lib/formatters";

export default function DashboardPage() {
  const { year, month, setFilters } = useEmployeeFilters();
  const summary = useDashboard(year, month);

  return (
    <div className="grid min-w-0 gap-5">
      <PeriodFilter year={year} month={month} onApply={(nextYear, nextMonth) => setFilters({
        year: nextYear, month: nextMonth ?? month,
      })} />
      <QueryContent result={summary}>{(data) => data ? (
        <>
          <section className={summarySurface} aria-labelledby="employee-dashboard-name">
            <h2 id="employee-dashboard-name" className="text-xl font-bold wrap-anywhere">{data.full_name}</h2>
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div className="min-w-0"><dt className="inline text-muted-foreground">كود الموظف </dt>
                <dd className="inline wrap-anywhere"><bdi dir="ltr">{data.employee_code}</bdi></dd></div>
              <div className="min-w-0"><dt className="inline text-muted-foreground">المسمى الوظيفي </dt>
                <dd className="inline wrap-anywhere">{data.job_title ?? messages.unavailable}</dd></div>
            </dl>
          </section>

          <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:items-start">
            <section className={summarySurface} aria-labelledby="dashboard-leave-title">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
                <h2 id="dashboard-leave-title" className={sectionHeading}>الإجازات · {formatYear(year)}</h2>
                <Link to={`/employee/leave?year=${year}`} className="text-link inline-flex min-h-11 items-center gap-2">
                  تفاصيل الإجازات <ArrowLeft size={16} aria-hidden="true" />
                </Link>
              </div>
              <LeaveBalance data={data} />
            </section>

            <section className={summarySurface} aria-labelledby="dashboard-overtime-title">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4">
                <h2 id="dashboard-overtime-title" className={sectionHeading}>العمل الإضافي</h2>
                <Link to={`/employee/overtime?year=${year}&month=${month}`} className="text-link inline-flex min-h-11 items-center gap-2">
                  تفاصيل العمل الإضافي <ArrowLeft size={16} aria-hidden="true" />
                </Link>
              </div>
              <div className="grid gap-4 divide-y divide-border">
                <div className="pb-4">
                  <h3 className="mb-2 font-semibold">{formatReportingMonth(monthStart(year, month))}</h3>
                  <OvertimeTotalsView data={{
                    total_hours: data.month_overtime_hours,
                    known_overtime_amount: data.month_known_overtime_amount,
                    total_overtime_amount: data.month_total_overtime_amount,
                    unrated_hours: data.month_unrated_hours,
                    has_unrated_hours: data.month_has_unrated_hours,
                  }} />
                </div>
                <div>
                  <h3 className="mb-2 font-semibold">سنة {formatYear(year)}</h3>
                  <OvertimeTotalsView data={{
                    total_hours: data.year_overtime_hours,
                    known_overtime_amount: data.year_known_overtime_amount,
                    total_overtime_amount: data.year_total_overtime_amount,
                    unrated_hours: data.year_unrated_hours,
                    has_unrated_hours: data.year_has_unrated_hours,
                  }} />
                </div>
              </div>
            </section>
          </div>
        </>
      ) : <FeedbackState kind="empty" title="لا تتوفر بيانات الموظف للفترة المحددة." />}</QueryContent>
    </div>
  );
}
