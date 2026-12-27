import { isLeaveType } from "@/features/employee/leave-types";
import { decimalValue as decimalDays } from "@/shared/lib/input-validation";

export { employeeBatchLimit as leaveBatchLimit, validEmployeeIds } from "@/features/employees/validation";
export { decimalDays };
export const balanceAdjustmentLimit = 999_999.99;

function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value) || Number(value.slice(0, 4)) < 1900) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : null;
}

export function calendarSpan(start: string, end: string) {
  const first = calendarDay(start);
  const last = calendarDay(end);
  return first === null || last === null || last < first ? null : (last - first) / 86_400_000 + 1;
}

export type LeaveEntryDraft = { type: string; start: string; end: string; days: string; notes: string };

export function validateLeaveEntry(draft: LeaveEntryDraft) {
  const span = calendarSpan(draft.start, draft.end);
  const days = decimalDays(draft.days, 0.01, span ?? 366);
  const dateError = span === null ? "أدخل تاريخين صالحين بين ١٩٠٠ و٩٩٩٩، على ألا تسبق النهاية البداية."
    : span > 366 ? "الحد الأقصى للفترة ٣٦٦ يومًا." : undefined;
  const daysError = days === null ? "أدخل عددًا موجبًا لا يتجاوز مدة الفترة، بمنزلتين عشريتين كحد أقصى."
    : draft.start.slice(0, 7) !== draft.end.slice(0, 7) && span !== days
      ? "للفترة الممتدة عبر أشهر، أدخل المدة التقويمية كاملة أو سجّل الأيام المحتسبة لكل شهر على حدة." : undefined;

  return {
    type: isLeaveType(draft.type) ? undefined : "اختر نوع الإجازة.",
    dates: dateError,
    days: daysError,
    notes: [...draft.notes].length > 2000 ? "الحد الأقصى للملاحظات ٢٠٠٠ حرف." : undefined,
    value: days,
  };
}
