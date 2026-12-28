import type { Identity, ImportPayload, ImportResult, Reconciliation, ReconcileRow, PreviewRow } from "./types";
import { DataRequestError } from "@/shared/lib/data-request-error";

export const importRowsLimit = 10000;
export const reconciliationLimit = 5000;
const payloadLimit = 8_000_000;
const encoder = new TextEncoder();

function separators(value: unknown): number {
  if (Array.isArray(value)) return Math.max(0, value.length - 1) + value.reduce<number>((sum, item) => sum + separators(item), 0);
  if (typeof value === "object" && value !== null) {
    const values = Object.values(value).filter((item) => item !== undefined);
    return values.length + Math.max(0, values.length - 1) + values.reduce<number>((sum, item) => sum + separators(item), 0);
  }
  return 0;
}

export function importLimitError(payload: ImportPayload) {
  if (!payload.p_rows.length || payload.p_rows.length > importRowsLimit) return "يجب أن تتضمن الدفعة من صف مطبّع واحد إلى ١٠٬٠٠٠ صف.";
  // Reserve token bytes and the spaces PostgreSQL adds when serializing JSONB.
  const bytes = encoder.encode(JSON.stringify({ ...payload, p_preview_token: "0".repeat(32) })).length;
  if (bytes + separators(payload.p_rows) > payloadLimit) return "تتجاوز حمولة الاستيراد ثمانية ميغابايت. راجع حجم الدفعة.";
  return null;
}

export function reconciliationLimitError(leave: Identity[], overtime: Identity[]) {
  if (leave.length > reconciliationLimit || overtime.length > reconciliationLimit) {
    return "الحد الأقصى للمطابقة ٥٬٠٠٠ صف هوية لكل مصدر.";
  }
  return null;
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const natural = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const optionalText = (value: unknown): string | null => typeof value === "string" ? value : null;

export function reviewMessage(reason: unknown) {
  if (typeof reason !== "string") return "راجع البيانات المرتبطة بهذا الصف.";
  if (/^Duplicate employee\/period/u.test(reason)) return "يتكرر كود الموظف والفترة في هذه الدفعة.";
  if (/^Existing employee name\/job/u.test(reason)) return "الاسم أو المسمى يتعارض مع السجل الوظيفي الموجود. راجع بيانات الموظف.";
  if (/^Unknown employee code/u.test(reason)) return "كود الموظف غير مسجل. سجّل الموظف أولًا أو استبعد الصف.";
  if (/^Existing annual entitlement/u.test(reason)) return "الاستحقاق السنوي الموجود يختلف عن الملف. راجع أرصدة الإجازات.";
  if (/^(Choose an active leave policy|Selected leave policy)/u.test(reason)) return "اختر سياسة إجازات نشطة للاستحقاق الجديد.";
  if (/^(Leave|Overtime) conflict/u.test(reason)) return "يتعارض الصف مع سجل نشط يدوي أو مستورد. راجع السجل الموجود قبل الاستيراد.";
  if (/^Work date falls outside/u.test(reason)) return "تاريخ العمل خارج الشهر المختار.";
  if (/^employee_code|^Invalid employee code/u.test(reason)) return "كود الموظف غير صالح.";
  if (/^full_name|^Invalid full_name/u.test(reason)) return "الاسم الكامل مطلوب ويجب أن يكون صالحًا.";
  return "رفض الخادم قيمة أو فترة في هذا الصف. راجع الحقول والبيانات الموجودة.";
}

export function parseImportResult(value: unknown, payload: ImportPayload): ImportResult {
  if (!record(value) || value.import_type !== payload.p_import_type || value.input_rows !== payload.p_rows.length ||
      !natural(value.would_insert) || !natural(value.would_skip) || !natural(value.blocked_rows) ||
      !Array.isArray(value.rows) || value.rows.length !== payload.p_rows.length) throw new DataRequestError("unexpected");
  const status = value.status;
  if (status !== "preview" && status !== "blocked" && status !== "stale_preview" && status !== "committed" && status !== "no_changes") {
    throw new DataRequestError("unexpected");
  }
  const indexes = new Set<number>();
  const rows = value.rows.map((entry: unknown): PreviewRow => {
    if (!record(entry) || !natural(entry.row) || entry.row < 1 || entry.row > payload.p_rows.length ||
      indexes.has(entry.row) || (entry.status !== "insert" && entry.status !== "skip" && entry.status !== "blocked")) {
      throw new DataRequestError("unexpected");
    }
    indexes.add(entry.row);
    if (entry.status !== "blocked" && (!natural(entry.inserted) || !natural(entry.skipped))) throw new DataRequestError("unexpected");
    return { row: entry.row, status: entry.status, employee_code: optionalText(entry.employee_code),
      inserted: natural(entry.inserted) ? entry.inserted : 0, skipped: natural(entry.skipped) ? entry.skipped : 0,
      reason: entry.status === "blocked" ? reviewMessage(entry.reason) : "" };
  });
  const token = optionalText(value.preview_token);
  const importId = optionalText(value.import_id);
  if ((status === "preview" && (!token || !/^[a-f0-9]{32}$/u.test(token) || value.blocked_rows !== 0))
      || (status === "committed" && !importId)
      || rows.filter((row) => row.status === "blocked").length !== value.blocked_rows) throw new DataRequestError("unexpected");

  return { status, input_rows: payload.p_rows.length, would_insert: value.would_insert, would_skip: value.would_skip,
    blocked_rows: value.blocked_rows, preview_token: status === "preview" ? token : null, import_id: importId, rows };
}

export function parseReconciliation(value: unknown): Reconciliation {
  if (!record(value) || !Array.isArray(value.rows) || !Array.isArray(value.invalid_rows)) throw new DataRequestError("unexpected");
  return {
    rows: value.rows.map((row: unknown): ReconcileRow => {
      if (!record(row) || typeof row.code !== "string" || typeof row.status !== "string" || !natural(row.leave_count) || !natural(row.overtime_count)) {
        throw new DataRequestError("unexpected");
      }
      return { code: row.code, status: row.status, employee_id: optionalText(row.employee_id), database_name: optionalText(row.database_name),
        database_active: typeof row.database_active === "boolean" ? row.database_active : null, leave_name: optionalText(row.leave_name),
        overtime_name: optionalText(row.overtime_name), leave_count: row.leave_count, overtime_count: row.overtime_count };
    }),
    invalid: value.invalid_rows.map((entry: unknown) => {
      if (!record(entry) || (entry.source !== "leave" && entry.source !== "overtime") || !natural(entry.row) || entry.row < 1) {
        throw new DataRequestError("unexpected");
      }
      return { source: entry.source, row: entry.row };
    }),
  };
}

function comparableName(name: string) { return name.trim().replace(/\s+/gu, " "); }

export function reconciliationNeedsReview(row: ReconcileRow) {
  const stored = row.database_name;
  return row.status === "duplicate_code" || row.status === "missing_name" || row.status === "name_conflict"
    || row.status === "database_name_conflict" || Boolean(stored &&
      [row.leave_name, row.overtime_name].some((source) => source !== null && comparableName(source) !== comparableName(stored)));
}
