import { LeaveSelect } from "@/features/leave/components/LeaveSelect";
import { useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatNumber } from "@/shared/lib/formatters";

export function LeavePolicySelector({ value, onChange, first, activeOnly, exclude, disabled, error }: {
  value: string;
  onChange: (value: string) => void;
  first: { value: string; label: string };
  activeOnly?: boolean;
  exclude?: string;
  disabled?: boolean;
  error?: string;
}) {
  const result = useLeavePolicies();
  return (
    <QueryContent result={result}>{(policies) => {
      const available = policies.filter((policy) => (!activeOnly || policy.is_active) && policy.id !== exclude);
      return (
        <LeaveSelect label="سياسة الإجازات" value={value} onChange={onChange} disabled={disabled} error={error}
          options={[first, ...available.map((policy) => ({
            value: policy.id,
            label: activeOnly ? `${policy.name} · ${formatNumber(policy.annual_days)} يوم` : policy.name,
          }))]} />
      );
    }}</QueryContent>
  );
}
