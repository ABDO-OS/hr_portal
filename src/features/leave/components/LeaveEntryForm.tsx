import { useState, type FormEvent } from "react";
import { isLeaveType, leaveLabels } from "@/features/employee/leave-types";
import { EmployeeSelector } from "@/features/employees/components/EmployeeSelector";
import type { EmployeeChoice } from "@/features/employees/types";
import { LeaveSelect } from "@/features/leave/components/LeaveSelect";
import { leaveError } from "@/features/leave/feedback";
import { useLeaveMutation } from "@/features/leave/hooks/useHRLeave";
import type { LeaveCommand } from "@/features/leave/types";
import { leaveBatchLimit, validateLeaveEntry, validEmployeeIds, type LeaveEntryDraft } from "@/features/leave/validation";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FormField } from "@/shared/components/forms/FormField";
import { cairoToday } from "@/shared/lib/formatters";
import { useUnsavedChanges } from "@/shared/hooks/useUnsavedChanges";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const typeOptions = [{ value: "none", label: "اختر النوع" }, ...Object.entries(leaveLabels).map(([value, label]) => ({ value, label }))];

type Props = {
  initialEmployee?: EmployeeChoice;
  reportingYear?: number;
  edit?: { id: string; employee: EmployeeChoice; draft: LeaveEntryDraft };
  onClose?: () => void;
  onSaved: () => void;
};

export function LeaveEntryForm({ initialEmployee, reportingYear, edit, onClose, onSaved }: Props) {
  const [initial] = useState<LeaveEntryDraft>(() => {
    const today = cairoToday();
    const start = reportingYear && Number(today.slice(0, 4)) !== reportingYear ? `${reportingYear}-01-01` : today;
    return edit?.draft ?? { type: "none", start, end: "", days: "", notes: "" };
  });
  const [draft, setDraft] = useState(initial);
  const [selected, setSelected] = useState<EmployeeChoice[]>(() => initialEmployee?.is_active ? [initialEmployee] : []);
  const [attempted, setAttempted] = useState(false);
  const mutation = useLeaveMutation();
  const dirty = draft.type !== initial.type || draft.start !== initial.start || draft.end !== initial.end
    || draft.days !== initial.days || draft.notes !== initial.notes
    || selected.length !== (initialEmployee?.is_active ? 1 : 0)
    || (selected.length === 1 && selected[0]?.id !== initialEmployee?.id);
  const errors = validateLeaveEntry(draft);
  const employeeIds = selected.map((employee) => employee.id);
  const invalidEmployees = !edit && (!validEmployeeIds(employeeIds) || selected.some((employee) => !employee.is_active));
  const operation = edit ? "leave_edit_record" : "leave_create_records";

  useUnsavedChanges(!edit && (dirty || mutation.isPending), true);

  function change(key: keyof LeaveEntryDraft, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (invalidEmployees || !isLeaveType(draft.type) || errors.dates || errors.days || errors.notes || errors.value === null) return;

    const period = {
      p_leave_type: draft.type,
      p_start_date: draft.start,
      p_end_date: draft.end,
      p_leave_days: errors.value,
      ...(draft.notes.trim() && { p_notes: draft.notes.trim() }),
    };
    const command: LeaveCommand = edit
      ? { name: "leave_edit_record", args: { p_entry_id: edit.id, ...period } }
      : { name: "leave_create_records", args: { p_employee_ids: employeeIds, ...period } };
    if (await mutation.submit(command)) {
      setAttempted(false);
      setDraft(initial);
      setSelected(initialEmployee?.is_active ? [initialEmployee] : []);
      onSaved();
    }
  }

  const form = (dismiss?: () => void) => (
    <form className="grid min-w-0 gap-4" noValidate onSubmit={(event) => void submit(event)}>
      <fieldset className={edit ? "grid min-w-0 gap-4" : "grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"}
        disabled={mutation.isPending}>
        {!edit && (
          <section className="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-4" aria-labelledby="leave-employees-heading">
            <h2 id="leave-employees-heading" className="text-lg font-bold">الموظفون</h2>
            <EmployeeSelector selected={selected} onChange={setSelected} limit={leaveBatchLimit} />
            {attempted && invalidEmployees && <p role="alert" className="text-sm text-destructive">اختر موظفًا نشطًا واحدًا على الأقل.</p>}
          </section>
        )}
        <div className={edit ? "grid min-w-0 gap-4" : "grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4"}>
          {!edit && <h2 className="text-lg font-bold">بيانات الإجازة</h2>}
          <LeaveSelect label="نوع الإجازة" value={draft.type} onChange={(value) => change("type", value)} options={typeOptions}
            disabled={mutation.isPending} error={attempted ? errors.type : undefined} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="تاريخ البداية">
              {(field) => <Input {...field} type="date" min="1900-01-01" max="9999-12-31" required dir="ltr" value={draft.start}
                onChange={(event) => change("start", event.target.value)} />}
            </FormField>
            <FormField label="تاريخ النهاية" error={attempted ? errors.dates : undefined}>
              {(field) => <Input {...field} type="date" min={draft.start || "1900-01-01"} max="9999-12-31" required dir="ltr" value={draft.end}
                onChange={(event) => change("end", event.target.value)} />}
            </FormField>
          </div>
          <FormField label="عدد أيام الإجازة" error={attempted ? errors.days : undefined}>
            {(field) => <Input {...field} type="number" inputMode="decimal" min="0.01" max={366} step="0.01" required
              value={draft.days} onChange={(event) => change("days", event.target.value)} />}
          </FormField>
          <FormField label="ملاحظات" description="اختياري" error={attempted ? errors.notes : undefined}>
            {(field) => <textarea {...field} rows={3} className="ui-control resize-y" value={draft.notes}
              onChange={(event) => change("notes", event.target.value)} />}
          </FormField>
        </div>
      </fieldset>
      {mutation.error && <FeedbackState kind="error" title={leaveError(mutation.error, operation)} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={mutation.isPending}>{edit ? "حفظ تعديل الإجازة" : "حفظ الإجازة"}</Button>
        {dismiss && <Button variant="secondary" disabled={mutation.isPending} onClick={dismiss}>إلغاء</Button>}
      </div>
    </form>
  );

  return edit && onClose ? (
    <FormDialog title="تعديل إجازة يدوية"
      description={`يشمل التعديل جميع أجزاء الإجازة المسجلة لـ ${edit.employee.full_name}.`}
      dirty={dirty} busy={mutation.isPending} onClose={onClose}>{form}</FormDialog>
  ) : form();
}
