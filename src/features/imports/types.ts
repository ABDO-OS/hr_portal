import type { LeaveType } from "@/features/employee/leave-types";

export type ImportType = "employees" | "leave" | "overtime";
export type RecordsImportType = Exclude<ImportType, "employees">;
export type Identity = { employee_code: string; full_name?: string; job_title?: string | null };
export type EmployeeImportRow = Identity & { full_name: string };
export type LeaveUsage = { leave_type: LeaveType; month: number | null; leave_days: number };
export type LeaveImportRow = {
  employee_code: string; entitled_days: number; carried_forward_days: number; settled_days: number;
  policy_id?: string; usage: LeaveUsage[];
};
export type OvertimeImportRow = { employee_code: string; work_date: string; hours: number; applied_hourly_rate: number | null };
export type ImportRow = EmployeeImportRow | LeaveImportRow | OvertimeImportRow;
export type SourceItem = { row: ImportRow; sourceRows: readonly number[]; identity: Identity };
export type SourceIssue = { row: number; kind: "error" | "warning"; message: string };
export type FileSettings = { type: ImportType; year: number; month: string; policyId: string };

export type ImportPayload = {
  p_import_type: ImportType; p_file_name: string; p_rows: ImportRow[];
  p_year?: number; p_month?: string; p_default_policy_id?: string;
};

export type PreviewRow = {
  row: number; status: "insert" | "skip" | "blocked"; employee_code: string | null;
  inserted: number; skipped: number; reason: string;
};
export type ImportResult = {
  status: "preview" | "blocked" | "stale_preview" | "committed" | "no_changes";
  input_rows: number; would_insert: number; would_skip: number; blocked_rows: number;
  preview_token: string | null; import_id: string | null; rows: PreviewRow[];
};
export type ReconcileRow = {
  code: string; status: string; employee_id: string | null; database_name: string | null;
  database_active: boolean | null; leave_name: string | null; overtime_name: string | null;
  leave_count: number; overtime_count: number;
};
export type Reconciliation = { rows: ReconcileRow[]; invalid: { source: RecordsImportType; row: number }[] };

export const importLabels: Record<ImportType, string> = {
  employees: "الموظفون", leave: "الإجازات", overtime: "العمل الإضافي",
};
export function isImportType(value: string | null): value is ImportType {
  return value === "employees" || value === "leave" || value === "overtime";
}
