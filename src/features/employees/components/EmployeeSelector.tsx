import { useState } from "react";
import { useEmployeeChoices } from "@/features/employees/hooks/useHREmployeeQueries";
import type { EmployeeChoice } from "@/features/employees/types";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { SearchField } from "@/shared/components/forms/SearchField";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function EmployeeSelector({ selected, onChange, limit, includeInactive = false }: {
  selected: readonly EmployeeChoice[];
  onChange: (selected: EmployeeChoice[]) => void;
  limit: number;
  includeInactive?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const result = useEmployeeChoices(search, page, includeInactive);
  const selectedIds = new Set(selected.map((employee) => employee.id));

  return (
    <div className="grid min-w-0 gap-3">
      <SearchField label="البحث عن موظف بالاسم أو الكود" initial="" onSearch={(value) => {
        setSearch(value);
        setPage(1);
      }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold" role="status">المحددون {formatNumber(selected.length)} من {formatNumber(limit)}</p>
        {selected.length > 0 && <Button variant="ghost" onClick={() => onChange([])}>مسح الاختيار</Button>}
      </div>
      {selected.length > 0 && (
        <details className="rounded-lg border border-border p-2">
          <summary className="cursor-pointer font-semibold">الموظفون المحددون</summary>
          <ul className="mt-2 grid max-h-44 gap-1 overflow-auto">
            {selected.map((employee) => (
              <li key={employee.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 wrap-anywhere">{employee.full_name} <bdi dir="ltr">{employee.employee_code}</bdi></span>
                <Button variant="ghost" aria-label={`إزالة ${employee.full_name}`} onClick={() => onChange(selected.filter(({ id }) => id !== employee.id))}>
                  إزالة
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          {rows.length ? (
            <div className="max-h-64 overflow-auto rounded-lg border border-border">
              {rows.map((employee) => (
                <label key={employee.id} className="flex min-h-11 items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selectedIds.has(employee.id)}
                    disabled={limit > 1 && selected.length >= limit && !selectedIds.has(employee.id)}
                    onChange={(event) => onChange(event.target.checked
                      ? limit === 1 ? [employee] : [...selected, employee] : selected.filter(({ id }) => id !== employee.id))} />
                  <span className="min-w-0 wrap-anywhere">{employee.full_name} <bdi dir="ltr">{employee.employee_code}</bdi>
                    {!employee.is_active && " · غير نشط"}</span>
                </label>
              ))}
            </div>
          ) : <FeedbackState kind="empty" title={includeInactive ? "لا يوجد موظفون مطابقون." : "لا يوجد موظفون نشطون مطابقون."} />}
          <Pagination page={page} hasNext={hasNext} onPage={setPage} label="صفحات اختيار الموظفين" />
        </>
      )}</QueryContent>
    </div>
  );
}
