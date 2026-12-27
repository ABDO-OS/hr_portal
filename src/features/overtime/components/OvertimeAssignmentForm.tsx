import { useState, type FormEvent } from "react";
import { EmployeeSelector } from "@/features/employees/components/EmployeeSelector";
import type { EmployeeChoice } from "@/features/employees/types";
import { employeeBatchLimit, validEmployeeIds } from "@/features/employees/validation";
import { OvertimePolicySelector } from "@/features/overtime/components/OvertimePolicySelector";
import { overtimeError } from "@/features/overtime/feedback";
import { useOvertimeMutation, useOvertimePolicies } from "@/features/overtime/hooks/useHROvertime";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { formatAmount, formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export default function OvertimeAssignmentForm({ employee, onClose, onSaved }: {
  employee?: EmployeeChoice;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState<EmployeeChoice[]>(employee ? [employee] : []);
  const [policyId, setPolicyId] = useState("none");
  const [reviewing, setReviewing] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const policies = useOvertimePolicies();
  const mutation = useOvertimeMutation();
  const clear = policyId === "clear";
  const policy = policies.data?.find((item) => item.id === policyId && item.is_active);
  const ids = selected.map(({ id }) => id);
  const eligible = validEmployeeIds(ids) && selected.every(({ is_active }) => is_active);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!eligible || (!clear && !policy) || mutation.isPending) return;
    if (!reviewing) {
      setReviewing(true);
      return;
    }
    const saved = await mutation.submit({
      name: "overtime_assign_policy",
      args: { p_employee_ids: ids, p_policy_id: policy?.id ?? null },
    });
    if (saved) onSaved();
  }

  return (
    <FormDialog title="تعيين سياسة العمل الإضافي"
      description={employee ? `${employee.full_name} · ${employee.employee_code}` : "اختر الموظفين النشطين لتعيين سياسة أو إزالة التعيين دفعة واحدة."}
      dirty={policyId !== "none" || (!employee && selected.length > 0)} busy={mutation.isPending} onClose={onClose}>{(dismiss) => (
      <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
        {reviewing ? (
          <div className="grid gap-3 rounded-lg border border-border p-3">
            <p className="font-bold">مراجعة تعيين {formatNumber(selected.length)} موظف</p>
            <p>{clear ? "سيُزال التعيين الحالي للمحددّين. يلزم تعيين سياسة نشطة قبل تسجيل ساعات جديدة."
              : `السياسة المختارة «${policy?.name ?? "غير متاحة"}» · سعر الساعة ${formatAmount(policy?.hourly_rate)}`}</p>
            {!clear && <p className="text-sm">سيحل السعر المختار محل السعر الحالي للعمليات الجديدة.</p>}
            <p className="text-sm text-muted-foreground">تحتفظ السجلات السابقة بأسعارها المطبقة. تُحفظ التغييرات للمجموعة دفعة واحدة.</p>
            <ul className="grid max-h-40 gap-1 overflow-auto text-sm">
              {selected.map((item) => <li key={item.id} className="wrap-anywhere">{item.full_name} <bdi dir="ltr">{item.employee_code}</bdi></li>)}
            </ul>
          </div>
        ) : (
          <>
            {!employee && <EmployeeSelector selected={selected} onChange={setSelected} limit={employeeBatchLimit} />}
            <OvertimePolicySelector value={policyId} onChange={setPolicyId} forAssignment
              error={attempted && !clear && !policy ? "اختر سياسة نشطة أو اختر إزالة التعيين." : undefined} />
          </>
        )}
        {attempted && !eligible && <FeedbackState kind="error" title="اختر من موظف نشط واحد إلى ٥٠٠ موظف نشط." />}
        {mutation.error && <FeedbackState kind="error" title={overtimeError(mutation.error, "overtime_assign_policy")} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={reviewing && clear ? "destructive" : "primary"} isLoading={mutation.isPending}
            disabled={reviewing && (!eligible || (!clear && !policy))}>
            {reviewing ? clear ? "تأكيد إزالة التعيين" : "تأكيد التعيين" : "مراجعة التعيين"}
          </Button>
          <Button variant="secondary" disabled={mutation.isPending} onClick={reviewing ? () => {
            setReviewing(false);
            mutation.reset();
            void policies.refetch();
          } : dismiss}>{reviewing ? "رجوع" : "إلغاء"}</Button>
        </div>
      </form>
    )}</FormDialog>
  );
}
