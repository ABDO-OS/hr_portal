import type { Database } from "@/shared/types/database";

type LeaveBalance = Database["public"]["Views"]["leave_balance_summary"]["Row"];

export const leaveLabels = {
  annual: "إجازة اعتيادية",
  casual: "إجازة عارضة",
  sick: "إجازة مرضية",
  work_injury: "إصابة عمل",
  authorized_absence: "غياب بإذن",
  unauthorized_absence: "غياب بدون إذن",
  marriage: "إجازة زواج",
  bereavement: "إجازة وفاة",
} as const;

export type LeaveType = keyof typeof leaveLabels;
export type LeavePeriod = "all" | "year" | number;

export const nonDeductibleFields = {
  sick: "sick_days",
  work_injury: "work_injury_days",
  authorized_absence: "authorized_absence_days",
  unauthorized_absence: "unauthorized_absence_days",
  marriage: "marriage_days",
  bereavement: "bereavement_days",
} as const satisfies Partial<Record<LeaveType, keyof LeaveBalance>>;

export function isLeaveType(value: string): value is LeaveType {
  return Object.hasOwn(leaveLabels, value);
}

export function leaveLabel(value: string | null) {
  return value && isLeaveType(value) ? leaveLabels[value] : "نوع غير محدد";
}

export type LeaveFilters = { year: number; type: LeaveType | null; period: LeavePeriod };
