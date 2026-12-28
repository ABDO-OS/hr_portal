import type { PostgrestError } from "@supabase/supabase-js";
import { parseImportResult, parseReconciliation, importLimitError, reconciliationLimitError } from "@/features/imports/contract";
import type { Identity, ImportPayload, ImportType, RecordsImportType } from "@/features/imports/types";
import { DataRequestError } from "@/shared/lib/data-request-error";
import { cairoToday } from "@/shared/lib/formatters";
import { supabase } from "@/shared/lib/supabase";

function client() {
  if (!supabase) throw new DataRequestError("unexpected");
  return supabase;
}

function read<T>({ data, error, status }: { data: T; error: PostgrestError | null; status: number }) {
  if (status === 401 || status === 403 || error?.code === "42501") throw new DataRequestError("denied");
  if (error) throw new DataRequestError(status === 0 || status === 408 || status === 429 || status >= 500
    ? "temporary" : "unexpected", error.code);
  return data;
}

export async function reconcileEmployees(leave: Identity[], overtime: Identity[], signal: AbortSignal) {
  if (reconciliationLimitError(leave, overtime)) throw new DataRequestError("unexpected", "limit");
  const result = read(await client().rpc("excel_reconcile_employees", { p_leave_rows: leave, p_overtime_rows: overtime })
    .abortSignal(signal).retry(false));
  return parseReconciliation(result);
}

export async function sendImport(payload: ImportPayload, token?: string, signal?: AbortSignal) {
  if (importLimitError(payload)) throw new DataRequestError("unexpected", "limit");
  let request = client().rpc("excel_import", { ...payload, ...(token && { p_preview_token: token }) }).retry(false);
  if (signal) request = request.abortSignal(signal);
  const result = parseImportResult(read(await request), payload);
  if ((!token && result.status !== "preview" && result.status !== "blocked") ||
      (token && result.status === "preview")) throw new DataRequestError("unexpected");
  return result;
}

export async function cancelImportedRecord(type: RecordsImportType, id: string) {
  const count = read(await client().rpc("excel_cancel_record", { p_import_type: type, p_entry_id: id }).retry(false));
  if (count !== 1) throw new DataRequestError("unexpected");
}

function cairoBoundary(nominal: number) {
  // Find the first instant in a Cairo calendar day, including midnight DST changes.
  const target = new Date(nominal);
  const day = target.getUTCFullYear() * 10000 + (target.getUTCMonth() + 1) * 100 + target.getUTCDate();
  let low = nominal - 86400000;
  let high = nominal + 86400000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (Number(cairoToday(new Date(mid)).replaceAll("-", "")) < day) low = mid + 1;
    else high = mid;
  }
  return new Date(low).toISOString();
}

export type HistoryFilters = { type: ImportType | null; day: string; page: number };

export async function readImportHistory(filters: HistoryFilters, signal: AbortSignal) {
  const size = 20;
  const start = (filters.page - 1) * size;
  let query = client().from("import_history").select("id,file_name,import_type,imported_at,imported_by,record_count,status");
  if (filters.type) query = query.eq("import_type", filters.type);
  if (filters.day) {
    const date = Date.parse(`${filters.day}T00:00:00Z`);
    query = query.gte("imported_at", cairoBoundary(date)).lt("imported_at", cairoBoundary(date + 86400000));
  }
  const rows = read(await query.order("imported_at", { ascending: false }).order("id", { ascending: false })
    .range(start, start + size).abortSignal(signal).retry(false));
  if (!rows) throw new DataRequestError("unexpected");
  return { rows: rows.slice(0, size), hasNext: rows.length > size };
}

export type HistoryRow = Awaited<ReturnType<typeof readImportHistory>>["rows"][number];
