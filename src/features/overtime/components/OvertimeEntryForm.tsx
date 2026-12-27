import { useState, type FormEvent } from "react";
import { EmployeeSelector } from "@/features/employees/components/EmployeeSelector";
import type { EmployeeChoice } from "@/features/employees/types";
import { employeeBatchLimit, validEmployeeIds } from "@/features/employees/validation";
import type { OvertimeRecord } from "@/features/overtime/api/overtime-api";
import { overtimeError } from "@/features/overtime/feedback";
import { useOvertimeMutation, useOvertimeReview } from "@/features/overtime/hooks/useHROvertime";
import { validateOvertimeRecord } from "@/features/overtime/validation";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FormField } from "@/shared/components/forms/FormField";
import { useUnsavedChanges } from "@/shared/hooks/useUnsavedChanges";
import { cairoToday, formatAmount, formatDateOnly, formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export function OvertimeEntryForm({ employee, entry, initialDate, onClose, onSaved }: {
  employee?: EmployeeChoice;
  entry?: OvertimeRecord;
  initialDate?: string;
  onClose?: () => void;
  onSaved: () => void;
}) {
  const [initial] = useState(() => ({ date: entry?.work_date ?? initialDate ?? cairoToday(),
    hours: entry ? String(entry.hours) : "", notes: entry?.notes ?? "" }));
  const [date, setDate] = useState(initial.date);
  const [hours, setHours] = useState(initial.hours);
  const [notes, setNotes] = useState(initial.notes);
  const [selected, setSelected] = useState<EmployeeChoice[]>(employee ? [employee] : []);
  const [reviewing, setReviewing] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const mutation = useOvertimeMutation();
  const ids = selected.map(({ id }) => id);
  const review = useOvertimeReview(ids, reviewing);
  const reviewRows = new Map(review.data?.map((row) => [row.id, row]));
  const invalidSelection = !entry && (!validEmployeeIds(ids) || selected.some((row) => !row.is_active));
  const blockedReview = !review.isSuccess || review.isFetching || selected.some(({ id }) => {
    const person = reviewRows.get(id);
    return !person?.is_active || !person.policy?.is_active;
  });
  const errors = validateOvertimeRecord(date, hours, notes);
  const dirty = date !== initial.date || hours !== initial.hours || notes !== initial.notes
    || selected.length !== (employee ? 1 : 0) || (selected.length === 1 && selected[0]?.id !== employee?.id);
  useUnsavedChanges(!entry && (dirty || mutation.isPending), true);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (invalidSelection || errors.dateError || errors.hoursError || errors.hours === null || errors.notesError || mutation.isPending) return;
    if (!entry && !reviewing) {
      setReviewing(true);
      return;
    }
    if (!entry && blockedReview) return;
    const fields = { p_work_date: date, p_hours: errors.hours, ...(notes.trim() && { p_notes: notes.trim() }) };
    const saved = await mutation.submit(entry
      ? { name: "overtime_edit_record", args: { ...fields, p_entry_id: entry.id } }
      : { name: "overtime_create_records", args: { ...fields, p_employee_ids: ids } });
    if (saved) {
      setDate(initial.date);
      setHours(initial.hours);
      setNotes(initial.notes);
      setSelected(employee ? [employee] : []);
      setReviewing(false);
      setAttempted(false);
      onSaved();
    }
  }

  const form = (dismiss?: () => void) => (
    <form className="grid min-w-0 gap-4" noValidate onSubmit={(event) => void submit(event)}>
      {reviewing ? (
        <section className="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-4" aria-label="مراجعة التسجيل">
          <h2 className="text-lg font-bold">مراجعة تسجيل العمل الإضافي</h2>
          <p>{formatNumber(selected.length)} موظف · {formatDateOnly(date)} · {formatNumber(errors.hours)} ساعة لكل موظف</p>
          <p className="text-sm text-muted-foreground">قد تختلف الأسعار بين الموظفين. يثبت الخادم السعر الفعّال لكل موظف عند الحفظ.</p>
          <QueryContent result={review}>{() => (
            <>
              <ul className="grid max-h-72 gap-2 overflow-auto rounded-lg border border-border p-3">
                {selected.map((person) => {
                  const current = reviewRows.get(person.id);
                  const eligible = current?.is_active && current.policy?.is_active;
                  return (
                    <li key={person.id} className="flex flex-wrap items-start justify-between gap-x-4 border-b border-border pb-2 last:border-b-0">
                      <span className="min-w-0 wrap-anywhere">{person.full_name} <bdi dir="ltr">{person.employee_code}</bdi></span>
                      <span className={eligible ? "text-muted-foreground" : "font-semibold text-warning"}>
                        {!current?.is_active ? "الموظف غير متاح أو غير نشط" : current.policy?.is_active
                          ? `${current.policy.name} · ${formatAmount(current.policy.hourly_rate)}` : "بلا سياسة نشطة"}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {blockedReview && !review.isFetching &&
                <p role="alert" className="text-sm text-destructive">راجع الموظفين المحددين وعيّن سياسة نشطة لكل موظف قبل الحفظ.</p>}
            </>
          )}</QueryContent>
        </section>
      ) : (
        <fieldset disabled={mutation.isPending} className={entry ? "grid min-w-0 gap-4" : "grid min-w-0 items-start gap-4 xl:grid-cols-2"}>
          {!entry && (
            <section className="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby="overtime-employees">
              <h2 id="overtime-employees" className="text-lg font-bold">الموظفون</h2>
              <EmployeeSelector selected={selected} onChange={setSelected} limit={employeeBatchLimit} />
              {attempted && invalidSelection && <p role="alert" className="text-sm text-destructive">اختر موظفًا نشطًا واحدًا على الأقل.</p>}
            </section>
          )}
          <div className={entry ? "grid min-w-0 gap-4" : "grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4"}>
            {!entry && <h2 className="text-lg font-bold">بيانات العمل الإضافي</h2>}
            <FormField label="تاريخ العمل" error={attempted ? errors.dateError : undefined}>
              {(field) => <Input {...field} type="date" dir="ltr" value={date} required onChange={(event) => setDate(event.target.value)} />}
            </FormField>
            <FormField label="عدد ساعات العمل الإضافي" error={attempted ? errors.hoursError : undefined}>
              {(field) => <Input {...field} type="number" inputMode="decimal" min="0.01" max={24} step="0.01" required
                value={hours} onChange={(event) => setHours(event.target.value)} />}
            </FormField>
            <FormField label="ملاحظات" description="اختياري" error={attempted ? errors.notesError : undefined}>
              {(field) => <textarea {...field} className="ui-control resize-y" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />}
            </FormField>
          </div>
        </fieldset>
      )}
      {mutation.error && <FeedbackState kind="error" title={overtimeError(mutation.error, entry ? "overtime_edit_record" : "overtime_create_records")} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={mutation.isPending} disabled={reviewing && blockedReview}>
          {entry ? "حفظ التعديل" : reviewing ? "تأكيد التسجيل" : "مراجعة التسجيل"}
        </Button>
        {reviewing && <Button variant="secondary" disabled={mutation.isPending} onClick={() => {
          setReviewing(false);
          mutation.reset();
        }}>رجوع</Button>}
        {dismiss && <Button variant="secondary" disabled={mutation.isPending} onClick={dismiss}>إلغاء</Button>}
      </div>
    </form>
  );

  return entry && onClose
    ? <FormDialog title="تعديل سجل عمل إضافي"
      description={`سعر الساعة الأصلي ${formatAmount(entry.applied_hourly_rate)}. يحسب الخادم مبلغ الساعات المعدّلة بهذا السعر، ويحفظ السجل السابق كملغى.`}
      dirty={dirty} busy={mutation.isPending} onClose={onClose}>{form}</FormDialog>
    : form();
}
