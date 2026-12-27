import { leaveError } from "@/features/leave/feedback";
import { useLeaveMutation } from "@/features/leave/hooks/useHRLeave";
import type { LeavePolicy } from "@/features/leave/types";
import { PolicyEditor } from "@/shared/components/forms/PolicyEditor";

export function LeavePolicyForm({ policy, onClose, onSaved }: {
  policy: LeavePolicy | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const mutation = useLeaveMutation();
  return (
    <PolicyEditor initial={policy ? { ...policy, value: policy.annual_days } : undefined}
      title={policy ? "تعديل سياسة إجازات" : "إضافة سياسة إجازات"}
      description="تُطبق الإعدادات عند التعيين. تظل الاستحقاقات السنوية المسجلة بالقيم المحفوظة حتى تعدّلها صراحة."
      deactivateDescription={`سيوقف تعطيل «${policy?.name}» استخدامها في التعيينات الجديدة، مع بقاء الاستحقاقات المرتبطة بها.`}
      valueLabel="أيام الاستحقاق السنوي" maxName={120} maxValue={366}
      valueError="أدخل قيمة من صفر إلى ٣٦٦ بمنزلتين عشريتين كحد أقصى."
      pending={mutation.isPending} error={mutation.error ? leaveError(mutation.error, "leave_policy_save") : undefined}
      onClose={onClose} onBack={mutation.reset}
      onSave={({ name, value, is_active }) => {
        void mutation.submit({ name: "leave_policy_save", args: {
          p_policy_id: policy?.id ?? null, p_name: name, p_annual_days: value, p_is_active: is_active,
        } }).then((saved) => { if (saved) onSaved(); });
      }} />
  );
}
