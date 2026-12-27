import type { PostgrestError } from "@supabase/supabase-js";
import { employeeSearchFilter } from "@/features/employees/employee-search";
import { monthStart } from "@/features/employee/reporting";
import type { BalanceFilters, HistoryFilters, LeaveCommand, LeavePolicy } from "@/features/leave/types";
import { leaveBatchLimit, validEmployeeIds } from "@/features/leave/validation";
import { DataRequestError } from "@/shared/lib/data-request-error";
import { supabase } from "@/shared/lib/supabase";

export const leavePageSize = 20;
const employeeFields = "id,employee_code,full_name,is_active";
const entryFields = "id,employee_id,leave_type,leave_year,reporting_period,period_precision,start_date,end_date,leave_days,source,notes,is_cancelled,manual_group_id";
const balanceFields = "id,employee_code,full_name,is_active,snapshot:employee_leave_years(policy_id,carried_forward_days,settled_days,policy:leave_policies(name)),balance:leave_balance_summary(entitled_days,available_days,annual_used_days,casual_used_days,remaining_days,is_overdrawn,sick_days,work_injury_days,authorized_absence_days,unauthorized_absence_days,marriage_days,bereavement_days)";

function client() {
  if (!supabase) throw new DataRequestError("unexpected");
  return supabase;
}

function read<T>({ data, error, status }: { data: T; error: PostgrestError | null; status: number }) {
  if (status === 401 || status === 403 || error?.code === "42501") throw new DataRequestError("denied");
  if (error?.code === "23505") throw new DataRequestError("duplicate");
  if (error) {
    const temporary = status === 0 || status === 408 || status === 429 || status >= 500;
    const code = error.code === "23P01" && error.message.startsWith("Manual leave conflicts with a legacy")
      ? "import_conflict" : error.code;
    throw new DataRequestError(temporary ? "temporary" : "unexpected", code);
  }
  return data;
}

function pageResult<T>(rows: T[] | null, size = leavePageSize) {
  if (!rows) throw new DataRequestError("unexpected");
  return { rows: rows.slice(0, size), hasNext: rows.length > size };
}

export async function readPolicies(signal: AbortSignal) {
  const policies: LeavePolicy[] = [];
  const size = 100;
  for (let offset = 0; ; offset += size) {
    const rows = read(await client().from("leave_policies").select("id,name,annual_days,is_active")
      .order("name").order("id").range(offset, offset + size - 1).retry(false).abortSignal(signal));
    if (!rows) throw new DataRequestError("unexpected");
    policies.push(...rows);
    if (rows.length < size) return policies;
  }
}

export async function readBalances(filters: BalanceFilters, page: number, signal: AbortSignal) {
  let query = client().from("employees").select(balanceFields)
    .eq("snapshot.year", filters.year).eq("balance.year", filters.year);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search));
  if (filters.employeeId) query = query.eq("id", filters.employeeId);
  if (filters.policyId) query = query.eq("snapshot.policy_id", filters.policyId);
  if (filters.entitlement === "missing") query = query.is("snapshot", null);
  if (filters.entitlement === "assigned" || filters.policyId) query = query.not("snapshot", "is", null);
  if (filters.overdrawn) query = query.eq("balance.is_overdrawn", true).not("balance", "is", null);

  const first = (page - 1) * leavePageSize;
  return pageResult(read(await query.order("full_name").order("id").range(first, first + leavePageSize)
    .retry(false).abortSignal(signal)));
}

export type EmployeeBalance = Awaited<ReturnType<typeof readBalances>>["rows"][number];

export async function readAssignmentCandidates(filters: BalanceFilters, signal: AbortSignal) {
  let query = client().from("employees").select("id,employee_code,full_name,is_active,snapshot:employee_leave_years()", { count: "exact" })
    .eq("is_active", true).eq("snapshot.year", filters.year).is("snapshot", null);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search));
  if (filters.employeeId) query = query.eq("id", filters.employeeId);
  const response = await query.order("full_name").order("id").limit(leaveBatchLimit + 1).retry(false).abortSignal(signal);
  const rows = read(response);
  if (!rows || response.count === null) throw new DataRequestError("unexpected");
  if (response.count > leaveBatchLimit) return { rows: [], tooMany: true };
  if (rows.length !== response.count) throw new DataRequestError("unexpected");
  return { rows, tooMany: false };
}

export async function readHistory(filters: HistoryFilters, page: number, signal: AbortSignal) {
  let query = client().from("leave_entries")
    .select(`${entryFields},snapshot:employee_leave_years!inner(employee:employees!inner(${employeeFields}))`)
    .eq("leave_year", filters.year);
  if (filters.employeeId) query = query.eq("employee_id", filters.employeeId);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search), { referencedTable: "snapshot.employee" });
  if (filters.type) query = query.eq("leave_type", filters.type);
  if (filters.status !== "all") query = query.eq("is_cancelled", filters.status === "cancelled");
  if (filters.source !== "all") query = query.eq("source", filters.source);
  if (filters.period === "year") query = query.eq("period_precision", "year");
  if (typeof filters.period === "number") {
    query = query.eq("reporting_period", monthStart(filters.year, filters.period)).neq("period_precision", "year");
  }
  const first = (page - 1) * leavePageSize;
  return pageResult(read(await query.order("reporting_period", { ascending: false })
    .order("start_date", { ascending: false, nullsFirst: false }).order("id").range(first, first + leavePageSize)
    .retry(false).abortSignal(signal)));
}

export type HistoryEntry = Awaited<ReturnType<typeof readHistory>>["rows"][number];

export async function readManualGroup(entry: HistoryEntry, signal: AbortSignal) {
  let query = client().from("leave_entries").select(entryFields)
    .eq("employee_id", entry.employee_id).eq("source", "manual").eq("is_cancelled", entry.is_cancelled);
  query = entry.manual_group_id ? query.eq("manual_group_id", entry.manual_group_id) : query.eq("id", entry.id);
  const rows = read(await query.order("start_date").order("id").limit(14).retry(false).abortSignal(signal));
  const [first, ...rest] = rows ?? [];
  // A maximal 366-day range can touch at most 13 calendar months.
  if (!first || !rows?.some((row) => row.id === entry.id) || rows.length > 13) throw new DataRequestError("unexpected", "P0002");
  return [first, ...rest] as const;
}

export type ManualGroup = Awaited<ReturnType<typeof readManualGroup>>;
export type ManualSegment = ManualGroup[number];

export async function readUsage(employeeId: string, year: number, signal: AbortSignal) {
  // Twelve monthly buckets and one undated annual bucket for each of the eight types.
  return read(await client().from("leave_usage_by_period").select("reporting_period,period_kind,leave_type,leave_days")
    .eq("employee_id", employeeId).eq("leave_year", year).order("reporting_period").order("period_kind").order("leave_type")
    .limit(104).retry(false).abortSignal(signal)) ?? [];
}

export async function performLeaveCommand(command: LeaveCommand) {
  switch (command.name) {
    case "leave_policy_save":
      read(await client().rpc(command.name, command.args).retry(false));
      return;
    case "leave_update_year":
      read(await client().rpc(command.name, command.args).retry(false));
      return;
    case "leave_cancel_record":
      read(await client().rpc(command.name, command.args).retry(false));
      return;
    case "leave_assign_policy":
    case "leave_create_records": {
      if (!validEmployeeIds(command.args.p_employee_ids)) throw new DataRequestError("unexpected", "22023");
      // Filter only the response. The RPC submits the complete atomic batch.
      read(await client().rpc(command.name, command.args).select("id").limit(1).retry(false));
      return;
    }
    case "leave_edit_record":
      read(await client().rpc(command.name, command.args).select("id").limit(1).retry(false));
  }
}
