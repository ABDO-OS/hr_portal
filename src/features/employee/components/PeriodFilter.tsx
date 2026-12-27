import { useState, type FormEvent } from "react";
import { validYear } from "@/features/employee/period";
import { FormField } from "@/shared/components/forms/FormField";
import { formatMonth } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

export const months = Array.from({ length: 12 }, (_, i) => i + 1);

type PeriodFilterProps = {
  year: number;
  month?: number;
  onApply: (year: number, month?: number) => void;
};

export function PeriodFilter(props: PeriodFilterProps) {
  return <PeriodForm key={`${props.year}-${props.month ?? ""}`} {...props} />;
}

function PeriodForm({ year, month, onApply }: PeriodFilterProps) {
  const [draftYear, setDraftYear] = useState(String(year));
  const [draftMonth, setDraftMonth] = useState(month);
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedYear = Number(draftYear);
    if (!validYear(selectedYear)) {
      setInvalid(true);
      event.currentTarget.querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    onApply(selectedYear, draftMonth);
  }

  return (
    <form
      aria-label="فترة العرض"
      className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
      noValidate
      onSubmit={submit}
    >
      <div className="min-w-0 sm:w-32">
        <FormField label="السنة" error={invalid ? "أدخل سنة بين ١٩٠٠ و٩٩٩٩." : undefined}>
          {(field) => (
            <Input {...field} type="number" inputMode="numeric" min={1900} max={9999} step={1}
              value={draftYear} onChange={(event) => { setDraftYear(event.target.value); setInvalid(false); }} />
          )}
        </FormField>
      </div>
      {draftMonth !== undefined && (
        <div className="min-w-0 sm:w-40">
          <FormField label="الشهر">
            {(field) => (
              <Select value={String(draftMonth)} onValueChange={(value) => setDraftMonth(Number(value))}>
                <SelectTrigger {...field}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {months.map((item) => <SelectItem key={item} value={String(item)}>{formatMonth(item)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </FormField>
        </div>
      )}
      <Button type="submit" variant="secondary" className={draftMonth !== undefined ? "col-span-2" : undefined}>عرض الفترة</Button>
    </form>
  );
}
