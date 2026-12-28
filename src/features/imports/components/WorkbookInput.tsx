import { useId, useRef } from "react";
import { Upload } from "lucide-react";
import type { useWorkbookSource } from "@/features/imports/hooks/useWorkbookSource";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function WorkbookInput({ source, label, onChange, disabled }: {
  source: ReturnType<typeof useWorkbookSource>;
  label: string;
  onChange: () => void;
  disabled: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  function pick(file?: File) {
    if (!file || disabled) return;
    onChange();
    void source.select(file);
  }

  return (
    <section className="grid min-w-0 gap-3" aria-label={label}>
      <div className="grid gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-4"
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
          event.preventDefault();
          if (event.dataTransfer.files.length === 1) pick(event.dataTransfer.files[0]);
        }}>
        <input id={id} ref={input} type="file" className="sr-only" tabIndex={-1} accept=".xlsx"
          aria-label={label} disabled={disabled} onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }} />
        {source.file ? (
          <div className="min-w-0">
            <p className="font-semibold wrap-anywhere"><bdi>{source.file.name}</bdi></p>
            <p className="text-sm text-muted-foreground">{formatNumber(source.file.size / 1024)} كيلوبايت</p>
          </div>
        ) : <p className="text-sm text-muted-foreground">اسحب ملف ‎.xlsx هنا أو اختره من جهازك.</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={disabled} onClick={() => input.current?.click()}>
            <Upload aria-hidden="true" />{source.file ? "استبدال الملف" : label}
          </Button>
          {source.file && <Button variant="ghost" disabled={disabled} onClick={() => { onChange(); source.remove(); }}>إزالة الملف</Button>}
        </div>
      </div>
      {source.loading && <FeedbackState kind="loading" title="جارٍ قراءة المصنف على جهازك…" />}
      {source.error && <FeedbackState kind="error" title={source.error} />}
      {source.workbook && <FieldSelect label="ورقة العمل" value={String(source.workbook.names.indexOf(source.sheet))} disabled={disabled}
        onChange={(value) => { onChange(); source.setSheet(source.workbook?.names[Number(value)] ?? ""); }}
        options={[{ value: "-1", label: "اختر الورقة" }, ...source.workbook.names.map((name, index) => ({
          label: name, value: String(index),
        }))]} />}
    </section>
  );
}
