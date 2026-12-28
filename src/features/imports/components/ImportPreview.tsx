import { useState } from "react";
import { ImportTable } from "./ImportTables";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { leaveLabel } from "@/features/employee/leave-types";
import { formatDateOnly, formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { importLabels, type ImportPayload, type ImportResult, type ImportRow } from "@/features/imports/types";

const labels = { insert: "إضافة", skip: "موجود بالفعل", blocked: "محظور" } as const;

function ReviewValues({ row }: { row: ImportRow | undefined }) {
  if (!row) return null;
  if ("usage" in row) return (
    <details>
      <summary className="cursor-pointer">الاستحقاق وبنود الاستخدام ({formatNumber(row.usage.length)})</summary>
      <p>استحقاق {formatNumber(row.entitled_days)} · مرحّل {formatNumber(row.carried_forward_days)} · مسوّى {formatNumber(row.settled_days)}</p>
      {row.usage.length > 0 && <ul className="list-inside list-disc">{row.usage.map((usage) => (
        <li key={`${usage.leave_type}:${usage.month}`}>{leaveLabel(usage.leave_type)} · {usage.month === null ? "سنوي"
          : `شهر ${formatNumber(usage.month)}`} · {formatNumber(usage.leave_days)} يوم</li>
      ))}</ul>}
    </details>
  );
  if ("work_date" in row) return (
    <div>{formatDateOnly(row.work_date)} · {formatNumber(row.hours)} ساعة
      <p>السعر التاريخي {row.applied_hourly_rate === null ? "غير معروف" : formatNumber(row.applied_hourly_rate)}</p>
    </div>
  );
  return <div className="wrap-anywhere">{row.full_name}{row.job_title && <p>{row.job_title}</p>}</div>;
}

export function ImportPreview({ result, payload, sourceRows, onExclude, busy }: {
  result: ImportResult;
  payload: ImportPayload;
  sourceRows: readonly (readonly number[])[];
  onExclude: (rows: readonly number[]) => void;
  busy: boolean;
}) {
  const [filter, setFilter] = useState("all");

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="import-preview-title">
      <h2 id="import-preview-title" className="text-xl font-bold">معاينة الخادم</h2>
      <p className="text-sm wrap-anywhere"><bdi>{payload.p_file_name}</bdi> · {importLabels[payload.p_import_type]}
        {payload.p_year && <> · <bdi>{payload.p_year}</bdi></>}
        {payload.p_month && <> · <bdi>{payload.p_month.slice(0, 7)}</bdi></>}
      </p>
      {result.status === "blocked" && <FeedbackState kind="error" title="تتضمن المعاينة صفوفًا محظورة."
        description="راجع أسباب الحظر واستبعد الصفوف أو صحّح الملف ثم اطلب معاينة جديدة." />}
      {result.status === "stale_preview" && <FeedbackState kind="error" title="تغيّرت البيانات بعد المعاينة."
        description="اطلب معاينة جديدة وراجعها قبل التأكيد." />}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["صفوف مطبّعة", result.input_rows], ["سجلات ستُضاف", result.would_insert],
          ["سجلات مطابقة ستُتخطى", result.would_skip], ["صفوف محظورة", result.blocked_rows],
        ].map(([label, raw]) => (
          <div key={label} className="min-w-0 rounded-lg border border-border bg-card p-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-lg font-bold">{formatNumber(Number(raw))}</dd>
          </div>
        ))}
      </dl>
      <div className="max-w-xs">
        <FieldSelect label="حالة صف المعاينة" value={filter} onChange={setFilter}
          options={[{ value: "all", label: "كل الحالات" }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
      </div>
      <ImportTable key={filter} caption="نتائج معاينة الاستيراد" rowKey={(row) => row.row}
        rows={result.rows.filter((row) => filter === "all" || row.status === filter)}
        columns={[
          { id: "row", label: "صفوف الملف", cell: (row) => {
            const numbers = sourceRows[row.row - 1] ?? [];
            return numbers.length > 5 ? `${numbers.slice(0, 5).map(formatNumber).join("، ")} …` : numbers.map(formatNumber).join("، ");
          } },
          { id: "code", label: "كود الموظف", cell: (row) => <bdi dir="ltr" className="wrap-anywhere">{row.employee_code ?? "—"}</bdi> },
          { id: "values", label: "القيم المطبّعة", cell: (row) => <ReviewValues row={payload.p_rows[row.row - 1]} /> },
          { id: "status", label: "الحالة", cell: (row) => <StatusBadge label={labels[row.status]} tone={row.status === "blocked" ? "warning" : "neutral"} /> },
          { id: "details", label: "التفاصيل", cell: (row) => row.reason ||
            `إضافة ${formatNumber(row.inserted)} · تخطّي ${formatNumber(row.skipped)}` },
        ]} actions={result.status === "blocked" ? (row) => row.status === "blocked" && (
          <Button variant="secondary" disabled={busy} onClick={() => onExclude(sourceRows[row.row - 1] ?? [])}>استبعاد من الدفعة</Button>
        ) : undefined} />
    </section>
  );
}
