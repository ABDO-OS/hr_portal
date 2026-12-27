import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { formatAmount, formatNumber } from "@/shared/lib/formatters";

export const summarySurface = "min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6";
export const sectionHeading = "text-lg font-bold sm:text-xl";

export function MetricList({ items, className }: {
  items: readonly { label: string; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3", className)}>
      {items.map(({ label, value }) => (
        <div className="min-w-0" key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-bold break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type LeaveSummary = {
  remaining_days: number | null;
  entitled_days: number | null;
  available_days: number | null;
  carried_forward_days: number | null;
  deductible_used_days: number | null;
  settled_days: number | null;
  annual_used_days: number | null;
  casual_used_days: number | null;
  is_overdrawn: boolean | null;
};

export function LeaveBalance({ data, detailed = false }: { data: LeaveSummary; detailed?: boolean }) {
  return (
    <div className="grid gap-5">
      <div className="rounded-lg bg-primary/10 p-4">
        <p className="font-semibold">رصيد الإجازات المتبقي</p>
        {data.remaining_days === null ? (
          <p className="mt-2 text-sm">لم يتم تحديد رصيد الإجازات</p>
        ) : (
          <>
            <p className={cn("mt-1 flex flex-wrap items-baseline gap-x-2", data.is_overdrawn && "text-destructive")}>
              <output className="text-4xl font-bold tabular-nums"><bdi>{formatNumber(data.remaining_days)}</bdi></output>
              <span>يوم</span>
            </p>
            {data.is_overdrawn && <p className="mt-1 text-sm text-destructive">الرصيد بالسالب</p>}
          </>
        )}
      </div>
      <MetricList items={[
        { label: "الاستحقاق السنوي", value: formatNumber(data.entitled_days) },
        { label: "الرصيد المرحّل", value: formatNumber(data.carried_forward_days) },
        ...(detailed ? [
          { label: "الإجازات المتاحة", value: formatNumber(data.available_days) },
          { label: "الإجازات الاعتيادية المستخدمة", value: formatNumber(data.annual_used_days) },
          { label: "الإجازات العارضة المستخدمة", value: formatNumber(data.casual_used_days) },
        ] : [{ label: "أيام الإجازة المستخدمة", value: formatNumber(data.deductible_used_days) }]),
        { label: "الأيام المسوّاة", value: formatNumber(data.settled_days) },
      ]} />
    </div>
  );
}

export type OvertimeTotals = {
  total_hours: number | null;
  known_overtime_amount: number | null;
  total_overtime_amount: number | null;
  unrated_hours: number | null;
  has_unrated_hours: boolean | null;
};

export function OvertimeTotalsView({ data }: { data: OvertimeTotals | null }) {
  // The grouped views return no row for an empty period. Null fields of an existing row are preserved.
  const incomplete = data?.has_unrated_hours === true;
  const hours = data ? data.total_hours : 0;
  const total = data ? data.total_overtime_amount : 0;

  return (
    <MetricList className="sm:grid-cols-2" items={[
      { label: "عدد الساعات", value: formatNumber(hours) },
      { label: "إجمالي المبلغ", value: incomplete ? <span className="text-warning">غير مكتمل</span> : formatAmount(total) },
      ...(incomplete ? [
        { label: "المبلغ المحسوب", value: formatAmount(data?.known_overtime_amount) },
        { label: "ساعات دون سعر محدد", value: formatNumber(data?.unrated_hours) },
      ] : []),
    ]} />
  );
}
