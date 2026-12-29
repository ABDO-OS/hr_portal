import type { PostgrestError } from "@supabase/supabase-js";
import { monthEnd, monthStart } from "@/features/employee/period";
import { employeeSearchFilter } from "@/features/employees/employee-search";
import { validEmployeeIds } from "@/features/employees/validation";
import type { AssignmentFilters, OvertimeCommand, OvertimeHistoryFilters, OvertimePolicy } from "@/features/overtime/types";
import { DataRequestError } from "@/shared/lib/data-request-error";
import { supabase } from "@/shared/lib/supabase";

const pageSize = 20;
const policyFields = "id,name,hourly_rate,is_active";
const employeeFields = "id,employee_code,full_name,is_active";
const assignmentFields = "id,employee_code,full_name,is_active,overtime_policy_id,policy:overtime_policies(id,name,hourly_rate,is_active)";
const summaryFields = "entry_count,total_hours,known_overtime_amount,total_overtime_amount,unrated_hours,has_unrated_hours";

function client() {
  if (!supabase) throw new DataRequestError("unexpected");
  return supabase;
}

function read<T>({ data, error, status }: { data: T; error: PostgrestError | null; status: number }) {
  if (status === 401 || status === 403 || error?.code === "42501") throw new DataRequestError("denied");
  if (error?.code === "23505") throw new DataRequestError("duplicate");
  if (error) {
    const temporary = status === 0 || status === 408 || status === 429 || status >= 500;
    throw new DataRequestError(temporary ? "temporary" : "unexpected", error.code);
  }
  return data;
}

function pageResult<T>(rows: T[] | null) {
  if (!rows) throw new DataRequestError("unexpected");
  return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

export async function readOvertimePolicies(signal: AbortSignal) {
  const policies: OvertimePolicy[] = [];
  const size = 100;
  for (let offset = 0; ; offset += size) {
    const rows = read(await client().from("overtime_policies").select(policyFields).order("name").order("id")
      .range(offset, offset + size - 1).abortSignal(signal).retry(false));
    if (!rows) throw new DataRequestError("unexpected");
    policies.push(...rows);
    if (rows.length < size) return policies;
  }
}

export async function readAssignments(filters: AssignmentFilters, page: number, signal: AbortSignal) {
  let query = client().from("employees").select(`${assignmentFields},active_policy:overtime_policies()`)
    .eq("active_policy.is_active", true);
  if (filters.activeOnly) query = query.eq("is_active", true);
  if (filters.employeeId) query = query.eq("id", filters.employeeId);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search));
  if (filters.policyId) query = query.eq("overtime_policy_id", filters.policyId);
  if (filters.assignment === "active") query = query.not("active_policy", "is", null);
  if (filters.assignment === "missing") query = query.is("active_policy", null);
  const offset = (page - 1) * pageSize;
  return pageResult(read(await query.order("full_name").order("id").range(offset, offset + pageSize).abortSignal(signal).retry(false)));
}

export type OvertimeAssignee = Awaited<ReturnType<typeof readAssignments>>["rows"][number];

export async function readReviewEmployees(ids: string[], signal: AbortSignal) {
  if (!validEmployeeIds(ids)) throw new DataRequestError("unexpected", "22023");
  // Keep each URL comfortably below gateway request-target limits.
  const requests = [];
  for (let start = 0; start < ids.length; start += 100) {
    requests.push(client().from("employees").select(assignmentFields).in("id", ids.slice(start, start + 100))
      .abortSignal(signal).retry(false));
  }
  return (await Promise.all(requests)).flatMap((response) => read(response) ?? []);
}

export async function readOvertimeRecords(filters: OvertimeHistoryFilters, page: number, signal: AbortSignal) {
  let query = client().from("overtime_entries").select(
    `id,employee_id,work_date,hours,overtime_policy_id,applied_hourly_rate,source,notes,is_cancelled,employee:employees!inner(${employeeFields})`,
  );
  query = filters.date ? query.eq("work_date", filters.date) : query
    .gte("work_date", monthStart(filters.year, filters.annual ? 1 : filters.month)).lte("work_date", monthEnd(filters.year, filters.annual ? 12 : filters.month));
  if (filters.employeeId) query = query.eq("employee_id", filters.employeeId);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search), { referencedTable: "employee" });
  if (filters.policyId) query = query.eq("overtime_policy_id", filters.policyId);
  if (filters.status !== "all") query = query.eq("is_cancelled", filters.status === "cancelled");
  if (filters.source !== "all") query = query.eq("source", filters.source);
  if (filters.missingRate) query = query.is("applied_hourly_rate", null);
  const offset = (page - 1) * pageSize;
  const { rows, hasNext } = pageResult(read(await query.order("work_date", { ascending: false }).order("id")
    .range(offset, offset + pageSize).abortSignal(signal).retry(false)));

  // The amounts view excludes cancelled rows. Read the visible active page in a single batch.
  const active = rows.filter((row) => !row.is_cancelled).map((row) => row.id);
  const amounts = active.length ? read(await client().from("overtime_entry_amounts").select("id,overtime_amount")
    .in("id", active).abortSignal(signal).retry(false)) : [];
  const amountsById = new Map(amounts?.map((row) => [row.id, row.overtime_amount]));
  return { rows: rows.map((row) => ({ ...row, amount: amountsById.get(row.id) ?? null })), hasNext };
}

export type OvertimeRecord = Awaited<ReturnType<typeof readOvertimeRecords>>["rows"][number];

export async function readOvertimeSummaries(employeeId: string, year: number, month: number, signal: AbortSignal) {
  const [monthly, yearly] = await Promise.all([
    client().from("overtime_monthly_summary").select(summaryFields).eq("employee_id", employeeId)
      .eq("reporting_year", year).eq("reporting_month", monthStart(year, month)).abortSignal(signal).retry(false).maybeSingle(),
    client().from("overtime_yearly_summary").select(summaryFields).eq("employee_id", employeeId)
      .eq("reporting_year", year).abortSignal(signal).retry(false).maybeSingle(),
  ]);
  return { month: read(monthly), year: read(yearly) };
}

export type OvertimeTotals = Awaited<ReturnType<typeof readOvertimeSummaries>>["month"];

export async function performOvertimeCommand(command: OvertimeCommand) {
  switch (command.name) {
    case "overtime_assign_policy":
    case "overtime_create_records":
      if (!validEmployeeIds(command.args.p_employee_ids)) throw new DataRequestError("unexpected", "22023");
      read(await client().rpc(command.name, command.args).select("id").limit(1).retry(false));
      return;
    case "overtime_edit_record":
    case "overtime_policy_save":
    case "overtime_cancel_record":
      read(await client().rpc(command.name, command.args).retry(false));
  }
}
