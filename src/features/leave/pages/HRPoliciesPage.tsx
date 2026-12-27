import { LeavePolicyForm } from "@/features/leave/components/LeavePolicyForm";
import { useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import { PolicySection } from "@/shared/components/display/PolicySection";
import { formatNumber } from "@/shared/lib/formatters";

export function LeavePoliciesSection() {
  const policies = useLeavePolicies();
  return (
    <PolicySection title="سياسات الإجازات" description="تحدد السياسة الاستحقاق السنوي عند تعيينها للموظف."
      addLabel="إضافة سياسة إجازات" empty="لا توجد سياسات إجازات." success="تم حفظ سياسة الإجازات."
      policies={policies}
      value={{ id: "annual_days", label: "أيام الاستحقاق السنوي", cell: (row) => formatNumber(row.annual_days) }}
      renderEditor={(policy, close, saved) => <LeavePolicyForm policy={policy} onClose={close} onSaved={saved} />} />
  );
}
