import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function HistoryPagination({ page, hasNext, onPage }: {
  page: number;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  if (page === 1 && !hasNext) return null;
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="صفحات السجل">
      <Button variant="secondary" disabled={page === 1} onClick={() => onPage(page - 1)}>السابق</Button>
      <span className="text-sm text-muted-foreground">صفحة {formatNumber(page)}</span>
      <Button variant="secondary" disabled={!hasNext} onClick={() => onPage(page + 1)}>التالي</Button>
    </nav>
  );
}
