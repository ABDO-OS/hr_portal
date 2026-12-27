import { useOvertimePolicies } from "@/features/overtime/hooks/useHROvertime";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { formatAmount } from "@/shared/lib/formatters";

export function OvertimePolicySelector({ value, onChange, forAssignment = false, disabled, error }: {
  value: string;
  onChange: (value: string) => void;
  forAssignment?: boolean;
  disabled?: boolean;
  error?: string;
}) {
  const policies = useOvertimePolicies();
  return (
    <QueryContent result={policies}>{(rows) => (
      <FieldSelect label="سياسة العمل الإضافي" value={value} onChange={onChange} disabled={disabled} error={error}
        options={[
          ...(forAssignment ? [{ value: "none", label: "اختر الإجراء أو السياسة" }, { value: "clear", label: "إزالة التعيين الحالي" }]
            : [{ value: "all", label: "كل السياسات" }]),
          ...rows.filter((policy) => !forAssignment || policy.is_active).map((policy) => ({
            value: policy.id,
            label: forAssignment ? `${policy.name} · ${formatAmount(policy.hourly_rate)}` : policy.name,
          })),
        ]} />
    )}</QueryContent>
  );
}
