import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

export function Pagination({ page, hasNext, onPage, label = "صفحات السجل" }: {
  page: number;
  hasNext: boolean;
  onPage: (page: number) => void;
  label?: string;
}) {
  if (page === 1 && !hasNext) return null;
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2" aria-label={label}>
      <Button variant="secondary" disabled={page === 1} onClick={() => onPage(page - 1)}>السابق</Button>
      <span className="text-sm text-muted-foreground">صفحة {formatNumber(page)}</span>
      <Button variant="secondary" disabled={!hasNext} onClick={() => onPage(page + 1)}>التالي</Button>
    </nav>
  );
}
