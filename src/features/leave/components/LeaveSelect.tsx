import { FormField } from "@/shared/components/forms/FormField";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

export function LeaveSelect({ label, value, onChange, options, disabled, error }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  error?: string;
}) {
  return (
    <FormField label={label} error={error}>{(field) => (
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger {...field}><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    )}</FormField>
  );
}
