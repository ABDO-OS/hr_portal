import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router";
import { monthStart, PeriodFilter } from "@/features/employee/reporting";
import { useEmployeeChoice } from "@/features/employees/hooks/useHREmployeeQueries";
import { OvertimeAssignments } from "@/features/overtime/components/OvertimeAssignments";
import { OvertimeEntryForm } from "@/features/overtime/components/OvertimeEntryForm";
import { OvertimeHistory } from "@/features/overtime/components/OvertimeHistory";
import { OvertimePolicySelector } from "@/features/overtime/components/OvertimePolicySelector";
import { OvertimeSummary } from "@/features/overtime/components/OvertimeSummary";
import { useOvertimeFilters } from "@/features/overtime/hooks/useOvertimeFilters";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { FormField } from "@/shared/components/forms/FormField";
import { SearchField } from "@/shared/components/forms/SearchField";
import { cairoToday, formatReportingMonth } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const sections = [
  { id: "history", label: "سجل العمل الإضافي" },
  { id: "summary", label: "ملخص العمل الإضافي" },
  { id: "assignments", label: "تعيين أسعار الساعات" },
  { id: "new", label: "تسجيل عمل إضافي" },
] as const;

export default function HROvertimePage() {
  const filters = useOvertimeFilters();
  const { section, year, month, employeeId, history, assignments, update, urlWith } = filters;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const period = monthStart(year, month);
  const today = cairoToday();

  function showSummary(id: string) {
    update({ section: "summary", summaryEmployee: id });
  }

  return (
    <>
      <PageHeader title="إدارة العمل الإضافي" actions={
        <Link className="ui-button" data-variant="secondary" to="/hr/policies?section=overtime">سياسات العمل الإضافي</Link>
      } />
      <nav aria-label="أقسام إدارة العمل الإضافي" className="flex flex-wrap gap-2">
        {sections.map(({ id, label }) => (
          <Link key={id} className="ui-button" data-variant={section === id ? "primary" : "secondary"}
            aria-current={section === id ? "page" : undefined}
            to={{ search: urlWith({ section: id === "history" ? null : id }).toString() }}>{label}</Link>
        ))}
      </nav>

      {section === "new" ? (
        <>
          {saved && <FeedbackState kind="success" title="تم تسجيل العمل الإضافي وتحديث الملخصات." />}
          <Registration key={`${employeeId}:${period}`} employeeId={employeeId}
            date={today.slice(0, 7) === period.slice(0, 7) ? today : period} onSaved={() => setSaved(true)} />
        </>
      ) : (
        <>
          <div className="md:hidden">
            <Button variant="secondary" aria-expanded={filtersOpen} aria-controls="overtime-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}>
              <SlidersHorizontal aria-hidden="true" />
              {section === "assignments" ? "المرشحات" : `المرشحات · ${formatReportingMonth(period)}`}
            </Button>
          </div>
          <section id="overtime-filters" aria-label="مرشحات العمل الإضافي"
            className={`${filtersOpen ? "grid" : "hidden"} items-end gap-3 rounded-xl border border-border bg-card p-4 md:grid md:grid-cols-2 xl:grid-cols-3`}>
            {section !== "assignments" && <div className="md:col-span-2">
              <PeriodFilter year={year} month={section === "history" && history.annual ? undefined : month} onApply={(nextYear, nextMonth) => update({
                year: nextYear, month: nextMonth ?? month, date: null, historyPage: null,
              })} />
            </div>}
            {section !== "summary" && employeeId && <Button variant="secondary" onClick={() => update({
              employee: null, historyPage: null, assignmentPage: null,
            })}>عرض جميع الموظفين</Button>}
            {section === "assignments" && assignments.activeOnly && <Button variant="secondary" onClick={() => update({ employeeStatus: null, assignmentPage: null })}>النشطون فقط · عرض الجميع</Button>}
            {section === "history" && (
              <>
                {history.annual && <Button variant="secondary" onClick={() => update({range:null, historyPage:null})}>السنة الكاملة · عرض الشهر</Button>}
                <SearchField key={history.search} label="البحث بالاسم أو الكود" initial={history.search}
                  onSearch={(value) => update({ historyQ: value, historyPage: null })} />
                <FormField label="تاريخ العمل">{(field) => (
                  <Input {...field} type="date" dir="ltr" value={history.date ?? ""} onChange={(event) => {
                    const date = event.target.value;
                    const [selectedYear, selectedMonth] = date.split("-");
                    update({
                      date, range: null, historyPage: null,
                      ...(selectedYear && selectedMonth && { year: selectedYear, month: selectedMonth }),
                    });
                  }} />
                )}</FormField>
                <OvertimePolicySelector value={history.policyId ?? "all"} onChange={(id) => update({ historyPolicy: id, historyPage: null })} />
                <FieldSelect label="مصدر السجل" value={history.source} onChange={(source) => update({ source, historyPage: null })}
                  options={[{ value: "all", label: "كل المصادر" }, { value: "manual", label: "يدوي" }, { value: "excel", label: "مستورد" }]} />
                <FieldSelect label="حالة السجل" value={history.status} onChange={(status) => update({ status, historyPage: null })}
                  options={[{ value: "all", label: "كل الحالات" }, { value: "active", label: "نشط" }, { value: "cancelled", label: "ملغى" }]} />
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-primary" checked={history.missingRate}
                    onChange={(event) => update({ missingRate: event.target.checked ? "yes" : null, historyPage: null })} />
                  سجلات بلا سعر تاريخي
                </label>
              </>
            )}
            {section === "assignments" && (
              <>
                <SearchField key={assignments.search} label="البحث بالاسم أو الكود" initial={assignments.search}
                  onSearch={(value) => update({ assignmentQ: value, assignmentPage: null })} />
                <OvertimePolicySelector value={assignments.policyId ?? "all"} onChange={(id) => update({ assignmentPolicy: id, assignmentPage: null })} />
                <FieldSelect label="حالة التعيين" value={assignments.assignment} onChange={(assignment) => update({ assignment, assignmentPage: null })}
                  options={[{ value: "all", label: "كل التعيينات" }, { value: "active", label: "سياسة نشطة" }, { value: "missing", label: "بلا سياسة نشطة" }]} />
              </>
            )}
          </section>
          {section === "history" && <OvertimeHistory filters={history} page={filters.historyPage}
            onPage={(historyPage) => update({ historyPage })} onSummary={showSummary} />}
          {section === "assignments" && <OvertimeAssignments filters={assignments} page={filters.assignmentPage}
            onPage={(assignmentPage) => update({ assignmentPage })} onSummary={showSummary} />}
          {section === "summary" && <OvertimeSummary id={filters.summaryId} year={year} month={month}
            onEmployee={(id) => update({ summaryEmployee: id ?? "none" })} />}
        </>
      )}
    </>
  );
}

function Registration({ employeeId, date, onSaved }: { employeeId: string | null; date: string; onSaved: () => void }) {
  const employee = useEmployeeChoice(employeeId ?? "");
  if (!employeeId) return <OvertimeEntryForm initialDate={date} onSaved={onSaved} />;
  return <QueryContent result={employee}>{(row) => row?.is_active
    ? <OvertimeEntryForm employee={row} initialDate={date} onSaved={onSaved} />
    : <FeedbackState kind="empty" title="الموظف غير موجود أو غير نشط." />}</QueryContent>;
}
