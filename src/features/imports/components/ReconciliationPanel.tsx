import { useState } from "react";
import { reconciliationNeedsReview } from "@/features/imports/contract";
import type { Reconciliation, ReconcileRow } from "@/features/imports/types";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { FormField } from "@/shared/components/forms/FormField";
import { SearchInput } from "@/shared/components/forms/SearchInput";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { ImportTable } from "./ImportTables";

export type Decision = "exclude" | "accept";

function state(row: ReconcileRow): string {
  if (row.status === "duplicate_code") return "كود مكرر";
  if (row.status === "missing_name") return "اسم ناقص";
  if (reconciliationNeedsReview(row)) return "اختلاف في الاسم";
  if (row.status === "leave_only") return "في الإجازات فقط";
  if (row.status === "overtime_only") return "في العمل الإضافي فقط";
  return "مطابق";
}

export function ReconciliationPanel({ result, decisions, primaryCodes, onDecision, disabled }: {
  result: Reconciliation; decisions: ReadonlyMap<string, Decision>;
  primaryCodes: ReadonlySet<string>; onDecision: (code: string, value?: Decision) => void; disabled: boolean;
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const existing = result.rows.filter((row) => row.employee_id).length;
  const pending = result.rows.filter((row) => primaryCodes.has(row.code) && !decisions.has(row.code) &&
    (!row.employee_id || reconciliationNeedsReview(row))).length;

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="import-match-title">
      <h2 id="import-match-title" className="text-xl font-bold">مطابقة أكواد الموظفين</h2>
      <p className="text-sm text-muted-foreground">مطابق في النظام {formatNumber(existing)} · جديد {formatNumber(result.rows.length - existing)}
        {" · "}بانتظار مراجعتك {formatNumber(pending)}</p>
      {result.invalid.length > 0 && <p role="alert" className="text-sm text-destructive">
        وجد الخادم {formatNumber(result.invalid.length)} من صفوف الهوية غير الصالحة. راجع ملف المطابقة.
      </p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldSelect label="عرض نتائج المطابقة" value={filter} onChange={setFilter}
          options={[{ value: "all", label: "كل الأكواد" }, { value: "issues", label: "تحتاج إلى مراجعة" },
            { value: "new", label: "الموظفون الجدد" }, { value: "excluded", label: "الأكواد المستبعدة" }]} />
        <FormField label="البحث في المطابقة">{(field) => (
          <SearchInput {...field} value={search} onChange={(event) => setSearch(event.target.value)} />
        )}</FormField>
      </div>
      <ImportTable key={filter + ":" + query} caption="نتائج مطابقة الموظفين" rowKey={(row) => row.code}
        rows={result.rows.filter((row) => (!query || [row.code, row.leave_name, row.overtime_name, row.database_name]
          .some((value) => value?.toLowerCase().includes(query))) && (filter === "all" || (filter === "new" && !row.employee_id) ||
          (filter === "excluded" && decisions.get(row.code) === "exclude") ||
          (filter === "issues" && (!row.employee_id || reconciliationNeedsReview(row)))))}
        columns={[
          { id: "code", label: "كود الموظف", cell: (row) => <bdi dir="ltr" className="wrap-anywhere">{row.code}</bdi> },
          { id: "status", label: "المطابقة", cell: (row) => <div className="grid gap-1">
            <StatusBadge label={state(row)} tone={reconciliationNeedsReview(row) ? "warning" : "neutral"} />
            {!row.employee_id && <StatusBadge label="موظف جديد" tone="warning" />}
            <span className="text-sm">{row.leave_count > 0 && row.overtime_count > 0 ? "في الملفين" : row.leave_count > 0 ? "ملف الإجازات" : "ملف العمل الإضافي"}</span>
            {row.database_active === false && <span className="text-sm text-warning">الموظف غير نشط</span>}
          </div> },
          { id: "names", label: "الأسماء", cell: (row) => <div className="grid gap-1 text-sm">
            {row.leave_count > 0 && <span className="wrap-anywhere">الإجازات · {row.leave_name ?? "اسم ناقص"}</span>}
            {row.overtime_count > 0 && <span className="wrap-anywhere">العمل الإضافي · {row.overtime_name ?? "اسم ناقص"}</span>}
            {row.employee_id && <span className="font-semibold wrap-anywhere">النظام · {row.database_name ?? "—"}</span>}
          </div> },
        ]}
        actions={(row) => {
          if (!primaryCodes.has(row.code)) return <span className="text-sm text-muted-foreground">من ملف المطابقة</span>;
          const decision = decisions.get(row.code);
          if (decision) return <div className="grid justify-items-start gap-1">
            <span className="text-sm">{decision === "exclude" ? "مستبعد من الاستيراد" : "هوية النظام معتمدة"}</span>
            <Button variant="ghost" disabled={disabled} onClick={() => onDecision(row.code)}>تراجع</Button>
          </div>;
          return <div className="flex flex-wrap gap-2">
            {row.employee_id && reconciliationNeedsReview(row) && <Button variant="secondary" disabled={disabled}
              onClick={() => onDecision(row.code, "accept")}>اعتماد كود النظام</Button>}
            <Button variant="ghost" disabled={disabled} onClick={() => onDecision(row.code, "exclude")}>استبعاد الكود</Button>
          </div>;
        }} />
    </section>
  );
}
