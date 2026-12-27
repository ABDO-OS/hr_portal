import { useId, type Key, type ReactNode } from "react";
import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { LoadingSkeleton } from "@/shared/components/display/LoadingSkeleton";
import { messages } from "@/shared/config/messages";
import { Button } from "@/shared/ui/Button";

export type DataColumn<Row> = {
  id: string;
  label: string;
  cell: (row: Row) => ReactNode;
  sortable?: boolean;
};

type TableState =
  | { kind: "ready" }
  | { kind: "loading" }
  | { kind: "error"; retry?: () => void };

type DataTableProps<Row> = {
  caption: string;
  columns: readonly DataColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  state?: TableState;
  emptyMessage?: string;
  rowActions?: (row: Row) => ReactNode;
  mobileCards?: boolean;
  sorting?: {
    columnId: string;
    direction: "ascending" | "descending";
  };
  onSort?: (columnId: string) => void;
};

export function DataTable<Row>({
  caption, columns, rows, rowKey, state = { kind: "ready" }, emptyMessage,
  rowActions, sorting, onSort, mobileCards = false,
}: DataTableProps<Row>) {
  const captionId = useId();

  if (state.kind === "loading") return <LoadingSkeleton />;
  if (state.kind === "error") {
    return (
      <FeedbackState
        kind="error"
        action={state.retry && <Button variant="secondary" onClick={state.retry}>{messages.retry}</Button>}
      />
    );
  }
  if (rows.length === 0) return <FeedbackState kind="empty" title={emptyMessage} />;

  return (
    <div className="table-scroll" data-mobile-cards={mobileCards || undefined} role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className="data-table" role="table">
        <caption id={captionId} className="sr-only">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => {
              const sort = sorting?.columnId === column.id ? sorting.direction : undefined;
              const SortIcon = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ArrowDownUp;
              return (
                <th key={column.id} scope="col" role="columnheader" aria-sort={sort}>
                  {column.sortable && onSort ? (
                    <>
                      {mobileCards && <span className="md:hidden">{column.label}</span>}
                      <Button variant="ghost" className={mobileCards ? "-ms-3 hidden md:inline-flex" : "-ms-3"} onClick={() => onSort(column.id)}>
                        {column.label}
                        <SortIcon aria-hidden="true" />
                      </Button>
                    </>
                  ) : column.label}
                </th>
              );
            })}
            {rowActions && <th scope="col">الإجراءات</th>}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row">
              {columns.map((column) => (
                <td key={column.id} role="cell">
                  {mobileCards && <span className="table-mobile-label" aria-hidden="true">{column.label}</span>}
                  {column.cell(row)}
                </td>
              ))}
              {rowActions && (
                <td role="cell">
                  {mobileCards && <span className="table-mobile-label" aria-hidden="true">الإجراءات</span>}
                  {rowActions(row)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
