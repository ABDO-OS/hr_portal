import { useState, type Key } from "react";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { Pagination } from "@/shared/components/display/Pagination";

export function ImportTable<Row>({ caption, rows, columns, rowKey, actions }: {
  caption: string;
  rows: readonly Row[];
  columns: readonly DataColumn<Row>[];
  rowKey: (row: Row) => Key;
  actions?: (row: Row) => React.ReactNode;
}) {
  const [requestedPage, setPage] = useState(1);
  const length = 20;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(rows.length / length)));
  return (
    <div className="grid min-w-0 gap-3">
      <DataTable caption={caption} columns={columns} rows={rows.slice((page - 1) * length, page * length)}
        rowKey={rowKey} rowActions={actions} mobileCards emptyMessage="لا توجد نتائج مطابقة." />
      <Pagination page={page} hasNext={rows.length > page * length} onPage={setPage} label={`صفحات ${caption}`} />
    </div>
  );
}
