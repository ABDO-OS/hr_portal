import { useState, type FormEvent } from "react";
import { leaveError } from "@/features/leave/feedback";
import { useLeaveMutation } from "@/features/leave/hooks/useHRLeave";
import type { LeavePolicy } from "@/features/leave/types";
import { decimalDays } from "@/features/leave/validation";
import { LeaveSelect } from "@/features/leave/components/LeaveSelect";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FormField } from "@/shared/components/forms/FormField";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export function LeavePolicyForm({ policy, onClose, onSaved }: {
  policy: LeavePolicy | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(policy?.name ?? "");
  const [days, setDays] = useState(policy ? String(policy.annual_days) : "");
  const [active, setActive] = useState(policy?.is_active ?? true);
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mutation = useLeaveMutation();
  const annualDays = decimalDays(days, 0, 366);
  const nameValid = name.trim().length > 0 && [...name.trim()].length <= 120;
  const dirty = name !== (policy?.name ?? "") || days !== (policy ? String(policy.annual_days) : "") || active !== (policy?.is_active ?? true);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!nameValid || annualDays === null) return;
    if (policy?.is_active && !active && !confirming) {
      setConfirming(true);
      return;
    }
    if (await mutation.submit({ name: "leave_policy_save", args: {
      p_policy_id: policy?.id ?? null,
      p_name: name.trim(),
      p_annual_days: annualDays,
      p_is_active: active,
    } })) onSaved();
  }

  return (
    <FormDialog title={policy ? "تعديل سياسة إجازات" : "إضافة سياسة إجازات"}
      description="تُطبق الإعدادات عند التعيين. تظل الاستحقاقات السنوية المسجلة بالقيم المحفوظة حتى تعدّلها صراحة."
      dirty={dirty} busy={mutation.isPending} onClose={onClose}>{(dismiss) => (
      <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
        {confirming ? (
          <p className="rounded-lg border border-border p-3" role="alert">
            سيوقف تعطيل «{policy?.name}» استخدامها في التعيينات الجديدة، مع بقاء الاستحقاقات المرتبطة بها.
          </p>
        ) : (
          <fieldset disabled={mutation.isPending} className="grid min-w-0 gap-4">
            <FormField label="اسم السياسة" error={attempted && !nameValid ? "أدخل اسمًا من ١ إلى ١٢٠ حرفًا." : undefined}>
              {(field) => <Input {...field} value={name} required onChange={(event) => setName(event.target.value)} />}
            </FormField>
            <FormField label="أيام الاستحقاق السنوي"
              error={attempted && annualDays === null ? "أدخل قيمة من صفر إلى ٣٦٦ بمنزلتين عشريتين كحد أقصى." : undefined}>
              {(field) => <Input {...field} type="number" inputMode="decimal" min={0} max={366} step="0.01" required
                value={days} onChange={(event) => setDays(event.target.value)} />}
            </FormField>
            <LeaveSelect label="حالة السياسة" value={active ? "active" : "inactive"} disabled={mutation.isPending}
              onChange={(value) => setActive(value === "active")}
              options={[{ value: "active", label: "نشطة" }, { value: "inactive", label: "غير نشطة" }]} />
          </fieldset>
        )}
        {mutation.error && <FeedbackState kind="error" title={leaveError(mutation.error, "leave_policy_save")} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={confirming ? "destructive" : "primary"} isLoading={mutation.isPending}>
            {confirming ? "تأكيد تعطيل السياسة" : "حفظ السياسة"}
          </Button>
          {confirming
            ? <Button variant="secondary" disabled={mutation.isPending} onClick={() => { setConfirming(false); mutation.reset(); }}>رجوع</Button>
            : <Button variant="secondary" disabled={mutation.isPending} onClick={dismiss}>إلغاء</Button>}
        </div>
      </form>
    )}</FormDialog>
  );
}
