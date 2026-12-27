import { overtimeError } from "@/features/overtime/feedback";
import { useOvertimeMutation } from "@/features/overtime/hooks/useHROvertime";
import type { OvertimePolicy } from "@/features/overtime/types";
import { maxHourlyRate } from "@/features/overtime/validation";
import { PolicyEditor } from "@/shared/components/forms/PolicyEditor";

export function OvertimePolicyForm({ policy, onClose, onSaved }: {
  policy: OvertimePolicy | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const mutation = useOvertimeMutation();
  return (
    <PolicyEditor initial={policy ? { ...policy, value: policy.hourly_rate } : undefined}
      title={policy ? "تعديل سياسة عمل إضافي" : "إضافة سياسة عمل إضافي"}
      description="يُطبق السعر على التسجيلات الجديدة. تحتفظ السجلات السابقة بالسعر المطبق عند إنشائها."
      deactivateDescription={`يوقف تعطيل «${policy?.name}» استخدامها في التعيينات والتسجيلات الجديدة. تبقى الأسعار التاريخية محفوظة.`}
      valueLabel="سعر الساعة" maxName={150} maxValue={maxHourlyRate}
      valueError="أدخل سعرًا من صفر إلى ٩٬٩٩٩٬٩٩٩٬٩٩٩٫٩٩ بمنزلتين عشريتين كحد أقصى."
      pending={mutation.isPending} error={mutation.error ? overtimeError(mutation.error, "overtime_policy_save") : undefined}
      onClose={onClose} onBack={mutation.reset}
      onSave={({ name, value, is_active }) => {
        void mutation.submit({ name: "overtime_policy_save", args: {
          p_policy_id: policy?.id ?? null, p_name: name, p_hourly_rate: value, p_is_active: is_active,
        } }).then((saved) => { if (saved) onSaved(); });
      }} />
  );
}
