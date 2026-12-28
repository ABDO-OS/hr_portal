import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import type { HistoryRow } from "@/features/imports/api/import-api";
import { historyQuery } from "@/features/imports/hooks/import-cache";
import { importLabels, isImportType } from "@/features/imports/types";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { FormField } from "@/shared/components/forms/FormField";
import { formatNumber } from "@/shared/lib/formatters";
import { isDateOnly } from "@/shared/lib/input-validation";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const dateTime = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
const statusLabels = { succeeded: "مكتمل", pending: "قيد التنفيذ", failed: "تعذّر الاستيراد" } as const;

export function ImportHistory({ actor }: { actor: string }) {
  const [params, setParams] = useSearchParams();
  const rawType = params.get("importType");
  const type = isImportType(rawType) ? rawType : null;
  const rawDay = params.get("day") ?? "";
  const day = isDateOnly(rawDay) ? rawDay : "";
  const rawPage = Number(params.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 100000000 ? rawPage : 1;
  const query = useQuery(historyQuery(actor, { type, day, page }));

  function update(field: "importType" | "day" | "page", value: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (value) next.set(field, value);
    else next.delete(field);
    setParams(next);
  }

  const columns: DataColumn<HistoryRow>[] = [
    { id: "file", label: "الملف", cell: (row) => <bdi className="wrap-anywhere">{row.file_name}</bdi> },
    { id: "type", label: "النوع", cell: (row) => isImportType(row.import_type) ? importLabels[row.import_type] : "غير معروف" },
    { id: "date", label: "تاريخ الاستيراد بتوقيت القاهرة", cell: (row) => dateTime.format(new Date(row.imported_at)) },
    { id: "actor", label: "المستورد", cell: (row) => row.imported_by === actor ? "أنت" : row.imported_by ? "حساب موارد بشرية" : "غير متاح" },
    { id: "size", label: "السجلات المضافة", cell: (row) => formatNumber(row.record_count) },
    { id: "status", label: "الحالة", cell: (row) => (
      <StatusBadge label={statusLabels[row.status as keyof typeof statusLabels] ?? "غير معروفة"}
        tone={row.status === "succeeded" ? "positive" : "neutral"} />
    ) },
  ];

  return (
    <section className="grid min-w-0 gap-4">
      <div className="grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
        <FieldSelect label="نوع الدفعة" value={type ?? "all"} onChange={(value) => update("importType", value === "all" ? "" : value)}
          options={[{ value: "all", label: "كل الأنواع" }, ...Object.entries(importLabels).map(([value, label]) => ({ value, label }))]} />
        <FormField label="تاريخ الاستيراد">
          {(field) => <Input {...field} type="date" dir="ltr" value={day} onChange={(event) => update("day", event.target.value)} />}
        </FormField>
        {(type || day) && <Button variant="secondary" onClick={() => setParams({ section: "history" })}>مسح المرشحات</Button>}
      </div>
      <QueryContent result={query}>{({ rows, hasNext }) => (
        <>
          {rows.length ? <DataTable caption="دفعات الاستيراد" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards />
            : <FeedbackState kind="empty" title="لا توجد دفعات استيراد بهذه المرشحات." />}
          <Pagination page={page} hasNext={hasNext} onPage={(next) => update("page", next === 1 ? "" : String(next))}
            label="صفحات سجل الاستيراد" />
        </>
      )}</QueryContent>
    </section>
  );
}
