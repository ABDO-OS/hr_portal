import { useState } from "react";
import { FormField } from "@/shared/components/forms/FormField";
import { SearchInput } from "@/shared/components/forms/SearchInput";
import { Button } from "@/shared/ui/Button";

export function SearchField({ label, initial, onSearch }: {
  label: string;
  initial: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);

  function apply() {
    onSearch(value.trim());
  }

  return (
    <FormField label={label}>{(field) => (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
        <SearchInput {...field} value={value} maxLength={160} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply();
          }
        }} />
        <Button variant="secondary" onClick={apply}>بحث</Button>
      </div>
    )}</FormField>
  );
}
