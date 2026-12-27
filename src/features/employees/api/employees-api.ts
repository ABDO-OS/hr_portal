import type { PostgrestError } from "@supabase/supabase-js";
import { DataRequestError } from "@/shared/lib/data-request-error";
import { supabase } from "@/shared/lib/supabase";
import type { EmployeeEditableFields, EmployeeInsert } from "@/shared/types/database";
import type { DirectoryFilters } from "@/features/employees/types";
import { employeeSearchFilter } from "@/features/employees/employee-search";

export const directoryPageSize = 20;

function client() {
  if (!supabase) throw new DataRequestError("unexpected");
  return supabase;
}

function read<T>({ data, error, status }: { data: T; error: PostgrestError | null; status: number }) {
  if (status === 401 || status === 403 || error?.code === "42501") throw new DataRequestError("denied");
  if (error?.code === "23505") throw new DataRequestError("duplicate");
  if (error) {
    const temporary = status === 0 || status === 408 || status === 429 || status >= 500;
    throw new DataRequestError(temporary ? "temporary" : "unexpected");
  }
  return data;
}

const masterFields = "id,employee_code,full_name,job_title";
const directoryFields = "id,employee_code,full_name,job_title,is_active,account:profiles(is_active)";

export async function readDirectory(filters: DirectoryFilters, signal: AbortSignal) {
  let query = client().from("employees").select(directoryFields);
  if (filters.status !== "all") query = query.eq("is_active", filters.status === "active");
  if (filters.account === "linked") query = query.not("account", "is", null);
  if (filters.account === "unlinked") query = query.is("account", null);
  if (filters.search) query = query.or(employeeSearchFilter(filters.search));

  const first = (filters.page - 1) * directoryPageSize;
  const rows = read(await query.order(filters.sort, { ascending: filters.ascending }).order("id")
    .range(first, first + directoryPageSize).abortSignal(signal).retry(false));
  if (!rows) throw new DataRequestError("unexpected");
  return { rows: rows.slice(0, directoryPageSize), hasNext: rows.length > directoryPageSize };
}

export type DirectoryEmployee = Awaited<ReturnType<typeof readDirectory>>["rows"][number];

const choiceFields = "id,employee_code,full_name,is_active";

export async function readEmployeeChoices(search: string, page: number, signal: AbortSignal, includeInactive = false) {
  let query = client().from("employees").select(choiceFields);
  if (!includeInactive) query = query.eq("is_active", true);
  if (search) query = query.or(employeeSearchFilter(search));
  const first = (page - 1) * directoryPageSize;
  const rows = read(await query.order("full_name").order("id").range(first, first + directoryPageSize)
    .abortSignal(signal).retry(false));
  if (!rows) throw new DataRequestError("unexpected");
  return { rows: rows.slice(0, directoryPageSize), hasNext: rows.length > directoryPageSize };
}

export async function readEmployeeChoice(id: string, signal: AbortSignal) {
  return read(await client().from("employees").select(choiceFields).eq("id", id).abortSignal(signal).retry(false).maybeSingle());
}

export async function readEmployeeDetails(id: string, year: number, reportingMonth: string, signal: AbortSignal) {
  const row = read(await client().rpc("employee_dashboard_summary", {
    p_employee_id: id,
    p_year: year,
    p_month: reportingMonth,
  }).abortSignal(signal).retry(false).maybeSingle());
  if (row && row.employee_id !== id) throw new DataRequestError("unexpected");
  return row;
}

export async function insertEmployee({ employee_code, full_name, job_title }: EmployeeInsert) {
  return read(await client().from("employees").insert({ employee_code, full_name, job_title })
    .select(masterFields).retry(false).single());
}

export async function updateEmployee(id: string, { full_name, job_title }: EmployeeEditableFields) {
  const saved = read(await client().from("employees").update({ full_name, job_title }).eq("id", id)
    .select(masterFields).retry(false).maybeSingle());
  if (!saved) throw new DataRequestError("denied");
  return saved;
}
