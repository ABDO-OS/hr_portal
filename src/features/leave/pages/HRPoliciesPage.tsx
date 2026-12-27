import { useState } from "react";
import { Plus } from "lucide-react";
import { LeavePolicyForm } from "@/features/leave/components/LeavePolicyForm";
import { useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import type { LeavePolicy } from "@/features/leave/types";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

const columns: DataColumn<LeavePolicy>[] = [
  { id: "name", label: "اسم السياسة", cell: (row) => <strong className="wrap-anywhere">{row.name}</strong> },
  { id: "annual_days", label: "أيام الاستحقاق السنوي", cell: (row) => formatNumber(row.annual_days) },
  { id: "status", label: "حالة السياسة", cell: (row) => <StatusBadge label={row.is_active ? "نشطة" : "غير نشطة"}
    tone={row.is_active ? "positive" : "neutral"} /> },
];

export default function HRPoliciesPage() {
  const policies = useLeavePolicies();
  const [form, setForm] = useState<{ policy: LeavePolicy | null }>();
  const [saved, setSaved] = useState(false);

  return (
    <>
      <PageHeader title="السياسات" />
      <section className="grid gap-4" aria-labelledby="hr-leave-policy-heading">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" id="hr-leave-policy-heading">سياسات الإجازات</h2>
            <p className="text-sm text-muted-foreground">تحدد السياسة الاستحقاق السنوي عند تعيينها للموظف.</p>
          </div>
          <Button onClick={() => { setSaved(false); setForm({ policy: null }); }}><Plus aria-hidden="true" /> إضافة سياسة إجازات</Button>
        </header>
        {saved && <FeedbackState kind="success" title="تم حفظ سياسة الإجازات." />}
        <QueryContent result={policies}>{(rows) => (
          <DataTable caption="سياسات الإجازات" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards
            emptyMessage="لا توجد سياسات إجازات." rowActions={(row) => (
              <Button variant="secondary" onClick={() => { setSaved(false); setForm({ policy: row }); }}>تعديل السياسة</Button>
            )} />
        )}</QueryContent>
      </section>
      {form && <LeavePolicyForm policy={form.policy} onClose={() => setForm(undefined)} onSaved={() => {
        setForm(undefined);
        setSaved(true);
      }} />}
    </>
  );
}
