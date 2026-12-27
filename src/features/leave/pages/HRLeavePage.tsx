import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router";
import { leaveLabels } from "@/features/employee/leave-types";
import { PeriodFilter } from "@/features/employee/reporting";
import { useEmployeeChoice } from "@/features/employees/hooks/useHREmployeeQueries";
import { LeaveBalances } from "@/features/leave/components/LeaveBalances";
import { LeaveEntryForm } from "@/features/leave/components/LeaveEntryForm";
import { LeaveHistory } from "@/features/leave/components/LeaveHistory";
import { LeavePolicySelector } from "@/features/leave/components/LeavePolicySelector";
import { LeaveSelect } from "@/features/leave/components/LeaveSelect";
import { useLeaveWorkspaceFilters } from "@/features/leave/hooks/useLeaveWorkspaceFilters";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { SearchField } from "@/shared/components/forms/SearchField";
import { formatMonth, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

const sections = [
  { id: "balances", label: "أرصدة الإجازات" },
  { id: "history", label: "سجل الإجازات" },
  { id: "new", label: "تسجيل إجازة" },
] as const;

const periodOptions = [
  { value: "all", label: "كل الفترات" }, { value: "year", label: "سجلات سنوية" },
  ...Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: formatMonth(index + 1) })),
];
const leaveTypes = [{ value: "all", label: "كل الأنواع" }, ...Object.entries(leaveLabels).map(([value, label]) => ({ value, label }))];

export default function HRLeavePage() {
  const filters = useLeaveWorkspaceFilters();
  const { section, balances, history, employeeId, year, search, setFilters, urlWith } = filters;
  const [created, setCreated] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <>
      <PageHeader title="إدارة الإجازات" actions={
        <Link className="ui-button" data-variant="secondary" to="/hr/policies">سياسات الإجازات</Link>
      } />
      <nav aria-label="أقسام إدارة الإجازات" className="flex flex-wrap gap-2">
        {sections.map(({ id, label }) => (
          <Link key={id} className="ui-button" data-variant={section === id ? "primary" : "secondary"}
            aria-current={section === id ? "page" : undefined}
            to={{ search: `?${urlWith({ section: id === "balances" ? null : id }).toString()}` }}>{label}</Link>
        ))}
      </nav>

      {section === "new" ? (
        <>
          {created && <FeedbackState kind="success" title="تم تسجيل الإجازة وتحديث الأرصدة." />}
          <Registration key={`${employeeId}:${year}`} employeeId={employeeId} year={year} onSaved={() => setCreated(true)} />
        </>
      ) : (
        <>
          <div className="md:hidden">
            <Button variant="secondary" aria-expanded={filtersOpen} aria-controls="leave-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}>
              <SlidersHorizontal aria-hidden="true" /> مرشحات الإجازات · {formatYear(year)}
            </Button>
          </div>
          <section id="leave-filters" aria-label="مرشحات الإجازات"
            className={`${filtersOpen ? "grid" : "hidden"} items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 md:grid xl:grid-cols-3`}>
            <PeriodFilter year={year} onApply={(value) => setFilters({ year: value })} />
            <SearchField key={search} label="البحث بالاسم أو الكود" initial={search} onSearch={(value) => setFilters({ q: value })} />
            {employeeId && <Button variant="secondary" onClick={() => setFilters({ employee: null })}>عرض جميع الموظفين</Button>}
            {section === "balances" ? (
              <>
                <LeaveSelect label="حالة الاستحقاق" value={balances.entitlement} onChange={(value) => setFilters({
                  entitlement: value,
                  ...(value === "missing" && { policy: null, overdrawn: null }),
                })} options={[
                  { value: "all", label: "كل الاستحقاقات" }, { value: "assigned", label: "له استحقاق" }, { value: "missing", label: "بلا استحقاق" },
                ]} />
                <LeavePolicySelector value={balances.policyId ?? "all"} onChange={(value) => setFilters({ policy: value })}
                  disabled={balances.entitlement === "missing"} first={{ value: "all", label: "كل السياسات" }} />
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 accent-primary" checked={balances.overdrawn}
                    disabled={balances.entitlement === "missing"} onChange={(event) => setFilters({ overdrawn: event.target.checked ? "yes" : null })} />
                  الأرصدة السالبة فقط
                </label>
              </>
            ) : (
              <>
                <LeaveSelect label="نوع الإجازة" value={history.type ?? "all"} onChange={(value) => setFilters({ type: value })} options={leaveTypes} />
                <LeaveSelect label="حالة السجل" value={history.status} onChange={(value) => setFilters({ status: value })}
                  options={[{ value: "all", label: "كل الحالات" }, { value: "active", label: "نشطة" }, { value: "cancelled", label: "ملغاة" }]} />
                <LeaveSelect label="مصدر السجل" value={history.source} onChange={(value) => setFilters({ source: value })}
                  options={[{ value: "all", label: "كل المصادر" }, { value: "manual", label: "يدوي" }, { value: "excel", label: "مستورد" }]} />
                <LeaveSelect label="فترة السجل" value={String(history.period)} onChange={(value) => setFilters({ period: value })} options={periodOptions} />
              </>
            )}
          </section>
          {section === "balances"
            ? <LeaveBalances key={`${year}:${employeeId}`} filters={balances} page={filters.balancePage} onPage={(page) => setFilters({ balancePage: page })} />
            : <LeaveHistory filters={history} page={filters.historyPage} onPage={(page) => setFilters({ historyPage: page })} />}
        </>
      )}
    </>
  );
}

function Registration({ employeeId, year, onSaved }: {
  employeeId: string | null;
  year: number;
  onSaved: () => void;
}) {
  const employee = useEmployeeChoice(employeeId ?? "");
  if (!employeeId) return <LeaveEntryForm reportingYear={year} onSaved={onSaved} />;
  return <QueryContent result={employee}>{(row) => row?.is_active
    ? <LeaveEntryForm initialEmployee={row} reportingYear={year} onSaved={onSaved} />
    : <FeedbackState kind="empty" title="الموظف غير موجود أو غير نشط." />}</QueryContent>;
}
