import { useState, type FormEvent } from "react";
import type { EmployeeChoice } from "@/features/employees/types";
import { leaveError } from "@/features/leave/feedback";
import { useLeaveMutation, useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import type { LeaveSnapshot } from "@/features/leave/types";
import { balanceAdjustmentLimit, decimalDays, validEmployeeIds } from "@/features/leave/validation";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FormField } from "@/shared/components/forms/FormField";
import { formatNumber, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { LeavePolicySelector } from "./LeavePolicySelector";

export type EntitlementTarget =
  | { employees: readonly EmployeeChoice[]; snapshot?: undefined }
  | { employees: readonly [EmployeeChoice]; snapshot: LeaveSnapshot };

export default function LeaveEntitlementForm({ target, year, onClose, onSaved }: {
  target: EntitlementTarget;
  year: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { employees, snapshot } = target;
  const editing = Boolean(snapshot);
  const [policyId, setPolicyId] = useState("none");
  const [carry, setCarry] = useState(snapshot ? String(snapshot.carried_forward_days) : "");
  const [settled, setSettled] = useState(snapshot ? String(snapshot.settled_days) : "");
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const policies = useLeavePolicies();
  const mutation = useLeaveMutation();
  const policy = policies.data?.find((item) => item.id === policyId && item.is_active);
  const carriedDays = decimalDays(carry, -balanceAdjustmentLimit, balanceAdjustmentLimit);
  const settledDays = decimalDays(settled, 0, balanceAdjustmentLimit);
  const ids = employees.map(({ id }) => id);
  const invalidSelection = !editing && (!validEmployeeIds(ids) || employees.some((employee) => !employee.is_active));
  const dirty = policyId !== "none" || (snapshot && (carry !== String(snapshot.carried_forward_days) || settled !== String(snapshot.settled_days)));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if ((policyId !== "none" && !policy) || (!editing && (!policy || invalidSelection))) return;
    if (snapshot && (carriedDays === null || settledDays === null)) return;
    if ((!editing || policy) && !confirming) {
      setConfirming(true);
      return;
    }

    if (snapshot && carriedDays !== null && settledDays !== null) {
      if (await mutation.submit({ name: "leave_update_year", args: {
        p_employee_id: target.employees[0].id,
        p_year: year,
        p_carried_forward_days: carriedDays,
        p_settled_days: settledDays,
        ...(policy && { p_new_policy_id: policy.id }),
      } })) onSaved();
    } else if (policy && await mutation.submit({ name: "leave_assign_policy", args: {
      p_employee_ids: ids, p_year: year, p_policy_id: policy.id,
    } })) onSaved();
  }

  return (
    <FormDialog title={editing ? "تعديل الرصيد المرحّل والتسويات" : "تعيين سياسة إجازات"}
      description={editing
        ? `استحقاق ${employees[0]?.full_name} لعام ${formatYear(year)}. يمكنك اختيار سياسة مختلفة لتحديث استحقاق السنة صراحة.`
        : `تعيين استحقاق سنة ${formatYear(year)} لـ ${formatNumber(employees.length)} من الموظفين المحددين.`}
      dirty={Boolean(dirty)} busy={mutation.isPending} onClose={onClose}>{(dismiss) => (
      <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
        {confirming && policy ? (
          <div className="grid gap-2 rounded-lg border border-border p-3">
            <p className="font-semibold">{policy.name} · {formatNumber(policy.annual_days)} يومًا لكل موظف</p>
            {editing ? <p className="text-sm">سيحل استحقاق السياسة المختارة محل استحقاق هذه السنة.</p> :
              <p className="text-sm">يُنفّذ التعيين لجميع المحددين دفعة واحدة. إذا كان لأي منهم استحقاق مسجل، يُرفض التعيين بالكامل.</p>}
            <ul className="grid max-h-40 gap-1 overflow-auto text-sm">
              {employees.map((employee) => <li key={employee.id} className="wrap-anywhere">
                {employee.full_name} <bdi dir="ltr">{employee.employee_code}</bdi>
              </li>)}
            </ul>
          </div>
        ) : (
          <fieldset disabled={mutation.isPending} className="grid min-w-0 gap-4">
            {snapshot && (
              <>
                <FormField label="الرصيد المرحّل" description="يمكن إدخال قيمة موجبة أو سالبة."
                  error={attempted && carriedDays === null ? "أدخل قيمة بين ‎−٩٩٩٬٩٩٩٫٩٩ و٩٩٩٬٩٩٩٫٩٩ بمنزلتين عشريتين كحد أقصى." : undefined}>
                  {(field) => <Input {...field} type="number" inputMode="decimal" step="0.01" required value={carry}
                    onChange={(event) => setCarry(event.target.value)} />}
                </FormField>
                <FormField label="الأيام المسوّاة" error={attempted && settledDays === null
                  ? "أدخل قيمة من صفر إلى ٩٩٩٬٩٩٩٫٩٩ بمنزلتين عشريتين كحد أقصى." : undefined}>
                  {(field) => <Input {...field} type="number" inputMode="decimal" min={0} step="0.01" required value={settled}
                    onChange={(event) => setSettled(event.target.value)} />}
                </FormField>
              </>
            )}
            <LeavePolicySelector value={policyId} onChange={setPolicyId} activeOnly exclude={snapshot?.policy_id}
              disabled={mutation.isPending} first={{ value: "none", label: editing ? "الإبقاء على السياسة الحالية" : "اختر سياسة نشطة" }}
              error={attempted && (!editing || policyId !== "none") && !policy ? "اختر سياسة نشطة." : undefined} />
          </fieldset>
        )}
        {invalidSelection && <FeedbackState kind="error" title="اختر من موظف نشط واحد إلى ٥٠٠ موظف نشط." />}
        {mutation.error && <FeedbackState kind="error" title={leaveError(mutation.error, editing ? "leave_update_year" : "leave_assign_policy")} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={invalidSelection} isLoading={mutation.isPending}>
            {confirming ? "تأكيد التعيين" : editing ? "حفظ الاستحقاق" : "مراجعة التعيين"}
          </Button>
          <Button variant="secondary" disabled={mutation.isPending} onClick={confirming ? () => {
            setConfirming(false);
            mutation.reset();
          } : dismiss}>{confirming ? "رجوع" : "إلغاء"}</Button>
        </div>
      </form>
    )}</FormDialog>
  );
}
