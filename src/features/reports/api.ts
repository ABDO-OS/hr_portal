import { employeeSearchFilter } from "@/features/employees/employee-search";
import { monthStart } from "@/features/employee/period";
import { supabase } from "@/shared/lib/supabase";
import { DataRequestError } from "@/shared/lib/data-request-error";
import type { Database, Json } from "@/shared/types/database";

export type ReportRow = Database["public"]["Functions"]["employee_dashboard_summary"]["Returns"][number];
export type ReportKind = "employees" | "leave" | "overtime";
export type ReportFilters = {
  year: number; month: number; status: string; kind: ReportKind; annual: boolean;
  search: string; account: string; entitlement: string; policy: string; balance: string; policyId: string; activity: string; page: number;
};

function object(value: Json | undefined) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new DataRequestError("unexpected");
  return value;
}
function numeric(value: Json | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new DataRequestError("unexpected");
  return value;
}
function amount(value: Json | undefined) { return value === null ? null : numeric(value); }
function overtime(value: Json | undefined) {
  const row = object(value);
  return { entries: numeric(row.entry_count), hours: numeric(row.hours), unrated: numeric(row.unrated_hours),
    known: numeric(row.known_amount), total: amount(row.total_amount) };
}
export function parseDashboard(value: Json | null) {
  const root = object(value);
  const e = object(root.employees), l = object(root.leave), o = object(root.overtime);
  return {
    total: numeric(e.total_count), active: numeric(e.active_count), inactive: numeric(e.inactive_count),
    scope: numeric(e.scope_count), missingAccount: numeric(e.missing_profile_count), inactiveAccount: numeric(e.inactive_profile_count),
    assigned: numeric(l.entitlement_count), missing: numeric(l.missing_entitlement_count), overdrawn: numeric(l.overdrawn_count),
    remaining: amount(l.complete_remaining_days), knownRemaining: numeric(l.known_remaining_days),
    missingPolicy: numeric(o.missing_active_policy_count), monthEmployees: numeric(object(o.month).employee_count),
    monthly: overtime(o.month), yearly: overtime(o.year),
  };
}
function check(error: { code: string } | null, status: number) {
  if (error) throw new DataRequestError(status === 401 || status === 403 || error.code === "42501" ? "denied" : "temporary");
}
export async function readDashboard(year: number, month: number, inactive: boolean, signal: AbortSignal) {
  if (!supabase) throw new DataRequestError("unexpected");
  const response = await supabase.rpc("hr_dashboard_summary", {
    p_year: year, p_month: monthStart(year, month), p_include_inactive: inactive,
  }).abortSignal(signal).retry(false);
  check(response.error, response.status);
  return parseDashboard(response.data);
}

export async function readReport(f: ReportFilters, signal: AbortSignal) {
  if (!supabase) throw new DataRequestError("unexpected");
  let query = supabase.rpc("employee_dashboard_summary", { p_year: f.year, p_month: monthStart(f.year, f.month) }).select();
  if (f.status !== "all") query = query.eq("is_active", f.status === "active");
  if (f.search) query = query.or(employeeSearchFilter(f.search));
  if (f.kind === "employees" && f.account !== "all") query = query.eq("has_employee_profile", f.account !== "missing");
  if (f.kind === "employees" && f.account === "inactive") query = query.eq("employee_profile_is_active", false);
  if (f.kind !== "overtime" && f.entitlement !== "all") query = query.eq("has_leave_entitlement", f.entitlement === "assigned");
  if (f.kind !== "leave" && f.policy !== "all") query = query.eq("has_active_overtime_policy", f.policy === "assigned");
  if (f.kind === "leave") {
    if (f.policyId) query = query.eq("leave_policy_id", f.policyId);
    if (f.balance === "overdrawn") query = query.eq("is_overdrawn", true);
    if (f.balance === "zero") query = query.eq("remaining_days", 0);
  }
  if (f.kind === "overtime") {
    if (f.activity === "recorded") query = query.gt(f.annual ? "year_overtime_entry_count" : "month_overtime_entry_count", 0);
    if (f.activity === "unrated") query = query.eq(f.annual ? "year_has_unrated_hours" : "month_has_unrated_hours", true);
  }
  const offset = (f.page - 1) * 20;
  const response = await query.order("full_name").order("employee_id").range(offset, offset + 20).abortSignal(signal).retry(false);
  check(response.error, response.status);
  if (!response.data) throw new DataRequestError("unexpected");
  return { rows: response.data.slice(0, 20), hasNext: response.data.length > 20 };
}
