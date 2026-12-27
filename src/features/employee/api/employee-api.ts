import type { PostgrestError } from "@supabase/supabase-js";
import type { ActiveProfile } from "@/features/auth/types";
import type { LeaveFilters } from "@/features/employee/leave-types";
import { monthEnd, monthStart } from "@/features/employee/period";
import { supabase } from "@/shared/lib/supabase";

export type EmployeeActor = Extract<ActiveProfile, { role: "employee" }>;
export const historyPageSize = 20;

export class EmployeeReadError extends Error {
  constructor(
    readonly kind: "denied" | "temporary" | "unexpected",
    readonly code?: string,
  ) {
    super(kind);
  }
}

function client() {
  if (!supabase) throw new EmployeeReadError("unexpected");
  return supabase;
}

function read<T>({ data, error, status }: { data: T; error: PostgrestError | null; status: number }) {
  if (status === 401 || status === 403 || error?.code === "42501") {
    throw new EmployeeReadError("denied", error?.code);
  }
  if (error) {
    const temporary = status === 0 || status === 408 || status === 429 || status >= 500;
    throw new EmployeeReadError(temporary ? "temporary" : "unexpected", error.code);
  }
  return data;
}

function pageResult<Row>(rows: Row[] | null) {
  if (!rows) throw new EmployeeReadError("unexpected");
  return { rows: rows.slice(0, historyPageSize), hasNext: rows.length > historyPageSize };
}

export async function readDashboard(actor: EmployeeActor, year: number, month: number, signal: AbortSignal) {
  const row = read(await client().rpc("employee_dashboard_summary", {
    p_year: year,
    p_month: monthStart(year, month),
    p_employee_id: actor.employeeId,
  }).abortSignal(signal).retry(false).maybeSingle());

  if (row && row.employee_id !== actor.employeeId) throw new EmployeeReadError("denied");
  return row;
}

export async function readEmployee(actor: EmployeeActor, signal: AbortSignal) {
  return read(await client().from("employees")
    .select("full_name,employee_code,job_title,is_active,overtime_policies(hourly_rate,is_active)")
    .eq("id", actor.employeeId).abortSignal(signal).retry(false).maybeSingle());
}

export async function readLeaveBalance(actor: EmployeeActor, year: number, signal: AbortSignal) {
  return read(await client().from("leave_balance_summary")
    .select("entitled_days,carried_forward_days,settled_days,available_days,annual_used_days,casual_used_days,deductible_used_days,remaining_days,is_overdrawn,non_deductible_days,sick_days,work_injury_days,authorized_absence_days,unauthorized_absence_days,marriage_days,bereavement_days")
    .eq("employee_id", actor.employeeId).eq("year", year).abortSignal(signal).retry(false).maybeSingle());
}

export async function readLeaveHistory(actor: EmployeeActor, filters: LeaveFilters, page: number, signal: AbortSignal) {
  const first = (page - 1) * historyPageSize;
  let query = client().from("leave_entries")
    .select("id,leave_type,leave_days,period_precision,reporting_period,leave_year,start_date,end_date")
    .eq("employee_id", actor.employeeId).eq("leave_year", filters.year).eq("is_cancelled", false);

  if (filters.type) query = query.eq("leave_type", filters.type);
  if (filters.period === "year") query = query.eq("period_precision", "year");
  if (typeof filters.period === "number") {
    query = query.eq("reporting_period", monthStart(filters.year, filters.period)).neq("period_precision", "year");
  }

  return pageResult(read(await query.order("reporting_period", { ascending: false })
    .order("start_date", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false }).range(first, first + historyPageSize).abortSignal(signal).retry(false)));
}

export async function readLeaveUsage(actor: EmployeeActor, filters: LeaveFilters, signal: AbortSignal) {
  let query = client().from("leave_usage_by_period")
    .select("reporting_period,period_kind,leave_type,leave_year,leave_days,entry_count")
    .eq("employee_id", actor.employeeId).eq("leave_year", filters.year);

  if (filters.type) query = query.eq("leave_type", filters.type);
  if (filters.period === "year") query = query.eq("period_kind", "year");
  if (typeof filters.period === "number") {
    query = query.eq("period_kind", "month").eq("reporting_period", monthStart(filters.year, filters.period));
  }

  // A year has at most 13 reporting buckets (12 months and the yearly aggregate) across 8 leave types.
  return read(await query.order("reporting_period", { ascending: false }).order("period_kind").order("leave_type")
    .limit(13 * 8).abortSignal(signal).retry(false));
}

const overtimeFields = "entry_count,total_hours,known_overtime_amount,total_overtime_amount,unrated_hours,has_unrated_hours";

export async function readMonthlyOvertime(actor: EmployeeActor, year: number, month: number, signal: AbortSignal) {
  return read(await client().from("overtime_monthly_summary").select(overtimeFields)
    .eq("employee_id", actor.employeeId).eq("reporting_year", year)
    .eq("reporting_month", monthStart(year, month)).abortSignal(signal).retry(false).maybeSingle());
}

export async function readYearlyOvertime(actor: EmployeeActor, year: number, signal: AbortSignal) {
  return read(await client().from("overtime_yearly_summary").select(overtimeFields)
    .eq("employee_id", actor.employeeId).eq("reporting_year", year).abortSignal(signal).retry(false).maybeSingle());
}

export async function readOvertimeHistory(
  actor: EmployeeActor, year: number, month: number, page: number, signal: AbortSignal,
) {
  const first = (page - 1) * historyPageSize;
  const rows = read(await client().from("overtime_entry_amounts")
    .select("id,work_date,hours,applied_hourly_rate,overtime_amount,has_unrated_hours")
    .eq("employee_id", actor.employeeId).gte("work_date", monthStart(year, month)).lte("work_date", monthEnd(year, month))
    .order("work_date", { ascending: false }).order("id", { ascending: false })
    .range(first, first + historyPageSize).abortSignal(signal).retry(false));

  return pageResult(rows?.map((row) => {
    if (!row.id) throw new EmployeeReadError("unexpected");
    return { ...row, id: row.id };
  }) ?? null);
}
