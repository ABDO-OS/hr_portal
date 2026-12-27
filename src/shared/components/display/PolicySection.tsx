import { useId, useState, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { StatusBadge } from "@/shared/components/display/StatusBadge";
import { Button } from "@/shared/ui/Button";

export function PolicySection<Policy extends { id: string; name: string; is_active: boolean }>({
  title, description, addLabel, empty, success, policies, value, renderEditor,
}: {
  title: string;
  description: string;
  addLabel: string;
  empty: string;
  success: string;
  policies: UseQueryResult<Policy[], Error>;
  value: DataColumn<Policy>;
  renderEditor: (policy: Policy | null, close: () => void, saved: () => void) => ReactNode;
}) {
  const heading = useId();
  const [editor, setEditor] = useState<{ policy: Policy | null }>();
  const [saved, setSaved] = useState(false);
  function open(policy: Policy | null) {
    setSaved(false);
    setEditor({ policy });
  }

  return (
    <section className="grid gap-4" aria-labelledby={heading}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold" id={heading}>{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button onClick={() => open(null)}><Plus aria-hidden="true" />{addLabel}</Button>
      </header>
      {saved && <FeedbackState kind="success" title={success} />}
      <QueryContent result={policies}>{(rows) => (
        <DataTable caption={title} rows={rows} rowKey={(row) => row.id} mobileCards emptyMessage={empty} columns={[
          { id: "name", label: "اسم السياسة", cell: (row) => <strong className="wrap-anywhere">{row.name}</strong> },
          value,
          { id: "status", label: "حالة السياسة", cell: (row) =>
            <StatusBadge label={row.is_active ? "نشطة" : "غير نشطة"} tone={row.is_active ? "positive" : "neutral"} /> },
        ]} rowActions={(row) => (
          <Button variant="secondary" onClick={() => open(row)}>تعديل السياسة</Button>
        )} />
      )}</QueryContent>
      {editor && renderEditor(editor.policy, () => setEditor(undefined), () => {
        setEditor(undefined);
        setSaved(true);
      })}
    </section>
  );
}
