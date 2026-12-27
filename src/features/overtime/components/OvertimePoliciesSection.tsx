import { OvertimePolicyForm } from "@/features/overtime/components/OvertimePolicyForm";
import { useOvertimePolicies } from "@/features/overtime/hooks/useHROvertime";
import { PolicySection } from "@/shared/components/display/PolicySection";
import { formatAmount } from "@/shared/lib/formatters";

export function OvertimePoliciesSection() {
  const policies = useOvertimePolicies();
  return (
    <PolicySection title="سياسات العمل الإضافي" description="تحدد السياسة النشطة سعر الساعة عند تسجيل العمل الإضافي."
      addLabel="إضافة سياسة عمل إضافي" empty="لا توجد سياسات عمل إضافي." success="تم حفظ سياسة العمل الإضافي."
      policies={policies}
      value={{ id: "hourly_rate", label: "سعر الساعة", cell: (row) => formatAmount(row.hourly_rate) }}
      renderEditor={(policy, close, saved) => <OvertimePolicyForm policy={policy} onClose={close} onSaved={saved} />} />
  );
}
