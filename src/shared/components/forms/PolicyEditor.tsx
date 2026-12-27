import { useState, type FormEvent } from "react";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { FormField } from "@/shared/components/forms/FormField";
import { decimalValue } from "@/shared/lib/input-validation";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

type PolicyInput = { name: string; value: number; is_active: boolean };

export function PolicyEditor({ initial, title, description, deactivateDescription, valueLabel, maxName, maxValue, valueError,
  pending, error, onSave, onClose, onBack }: {
  initial?: PolicyInput;
  title: string;
  description: string;
  deactivateDescription: string;
  valueLabel: string;
  maxName: number;
  maxValue: number;
  valueError: string;
  pending: boolean;
  error?: string;
  onSave: (values: PolicyInput) => void;
  onClose: () => void;
  onBack: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [value, setValue] = useState(initial ? String(initial.value) : "");
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const amount = decimalValue(value, 0, maxValue);
  const nameValid = name.trim().length > 0 && [...name.trim()].length <= maxName;
  const dirty = name !== (initial?.name ?? "") || value !== (initial ? String(initial.value) : "") || active !== (initial?.is_active ?? true);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (pending || !nameValid || amount === null) return;
    if (initial?.is_active && !active && !confirming) {
      setConfirming(true);
      return;
    }
    onSave({ name: name.trim(), value: amount, is_active: active });
  }

  return (
    <FormDialog title={title} description={description} dirty={dirty} busy={pending} onClose={onClose}>{(dismiss) => (
      <form className="grid gap-4" noValidate onSubmit={submit}>
        {confirming ? (
          <p className="rounded-lg border border-border p-3" role="alert">{deactivateDescription}</p>
        ) : (
          <fieldset disabled={pending} className="grid min-w-0 gap-4">
            <FormField label="اسم السياسة" error={attempted && !nameValid
              ? `أدخل اسمًا من ١ إلى ${maxName.toLocaleString("ar-EG")} حرفًا.` : undefined}>
              {(field) => <Input {...field} value={name} required onChange={(event) => setName(event.target.value)} />}
            </FormField>
            <FormField label={valueLabel} error={attempted && amount === null ? valueError : undefined}>
              {(field) => <Input {...field} type="number" inputMode="decimal" min={0} max={maxValue} step="0.01" required
                value={value} onChange={(event) => setValue(event.target.value)} />}
            </FormField>
            <FieldSelect label="حالة السياسة" value={active ? "active" : "inactive"} disabled={pending}
              onChange={(chosen) => setActive(chosen === "active")}
              options={[{ value: "active", label: "نشطة" }, { value: "inactive", label: "غير نشطة" }]} />
          </fieldset>
        )}
        {error && <FeedbackState kind="error" title={error} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={confirming ? "destructive" : "primary"} isLoading={pending}>
            {confirming ? "تأكيد تعطيل السياسة" : "حفظ السياسة"}
          </Button>
          {confirming
            ? <Button variant="secondary" disabled={pending} onClick={() => { setConfirming(false); onBack(); }}>رجوع</Button>
            : <Button variant="secondary" disabled={pending} onClick={dismiss}>إلغاء</Button>}
        </div>
      </form>
    )}</FormDialog>
  );
}
