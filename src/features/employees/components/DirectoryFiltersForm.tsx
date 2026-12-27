import { useState } from "react";
import type { useEmployeeDirectoryFilters } from "@/features/employees/hooks/useEmployeeDirectoryFilters";
import { FormField } from "@/shared/components/forms/FormField";
import { SearchInput } from "@/shared/components/forms/SearchInput";
import { Button } from "@/shared/ui/Button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

type Props = ReturnType<typeof useEmployeeDirectoryFilters>;

export function DirectoryFiltersForm({ filters, setFilter, sortBy, clear, resetCount }: Props & { resetCount: number }) {
  return (
    <section aria-label="تصفية الموظفين" className="grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,1.4fr)_1fr_1fr_auto]">
      <DirectorySearch key={`${resetCount}:${filters.search}`} applied={filters.search} apply={(value) => setFilter("q", value)} />
      <FormField label="حالة الموظف">
        {(field) => <Select value={filters.status} onValueChange={(value) => setFilter("status", value)}>
          <SelectTrigger {...field}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الموظفين</SelectItem>
            <SelectItem value="active">نشط</SelectItem>
            <SelectItem value="inactive">غير نشط</SelectItem>
          </SelectContent>
        </Select>}
      </FormField>
      <FormField label="توفر حساب الدخول">
        {(field) => <Select value={filters.account} onValueChange={(value) => setFilter("account", value)}>
          <SelectTrigger {...field}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الحسابات</SelectItem>
            <SelectItem value="linked">لديه حساب دخول</SelectItem>
            <SelectItem value="unlinked">بلا حساب دخول</SelectItem>
          </SelectContent>
        </Select>}
      </FormField>
      <div className="md:hidden">
        <FormField label="الترتيب">
          {(field) => <Select value={`${filters.sort}:${String(filters.ascending)}`} onValueChange={(value) => {
            const [column, ascending] = value.split(":");
            sortBy(column === "employee_code" ? "employee_code" : "full_name", ascending === "true");
          }}>
            <SelectTrigger {...field}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="full_name:true">الاسم تصاعديًا</SelectItem>
              <SelectItem value="full_name:false">الاسم تنازليًا</SelectItem>
              <SelectItem value="employee_code:true">الكود تصاعديًا</SelectItem>
              <SelectItem value="employee_code:false">الكود تنازليًا</SelectItem>
            </SelectContent>
          </Select>}
        </FormField>
      </div>
      <Button variant="secondary" onClick={clear}>مسح المرشحات</Button>
    </section>
  );
}

function DirectorySearch({ applied, apply }: { applied: string; apply: (value: string) => void }) {
  const [draft, setDraft] = useState(applied);
  return (
    <form className="min-w-0 sm:col-span-2 xl:col-span-1" onSubmit={(event) => {
      event.preventDefault();
      apply(draft.trim());
    }}>
      <FormField label="البحث بالاسم أو الكود">
        {(field) => (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <SearchInput {...field} value={draft} maxLength={160} onChange={(event) => setDraft(event.target.value)} />
            <Button type="submit" variant="secondary">بحث</Button>
          </div>
        )}
      </FormField>
    </form>
  );
}
