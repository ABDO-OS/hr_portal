export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

// Projection of the public schema and the employee master fields writable by HR.
// RPC nullability follows the function's LEFT JOIN and CASE expressions.
type ReadTable<Row, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: never;
  Update: never;
  Relationships: Relationships;
};

type ReadView<Row> = { Row: Row; Relationships: [] };

type ProfileRow = {
  created_at: string;
  employee_id: string | null;
  is_active: boolean;
  role: string;
  session_not_before: string;
  updated_at: string;
  user_id: string;
};

type EmployeeRow = {
  employee_code: string;
  full_name: string;
  id: string;
  is_active: boolean;
  job_title: string | null;
  overtime_policy_id: string | null;
};

export type EmployeeEditableFields = Pick<EmployeeRow, "full_name" | "job_title">;
export type EmployeeInsert = EmployeeEditableFields & Pick<EmployeeRow, "employee_code">;

type OvertimePolicyRow = {
  hourly_rate: number;
  id: string;
  is_active: boolean;
  name: string;
};

type OvertimeRecordRow = {
  id: string;
  employee_id: string;
  work_date: string;
  hours: number;
  overtime_policy_id: string | null;
  applied_hourly_rate: number | null;
  source: string;
  notes: string | null;
  is_cancelled: boolean;
};

type OvertimeRecordArgs = { p_work_date: string; p_hours: number; p_notes?: string };

type LeaveEntryRow = {
  employee_id: string;
  end_date: string | null;
  id: string;
  is_cancelled: boolean;
  leave_days: number;
  leave_type: string;
  leave_year: number;
  manual_group_id: string | null;
  notes: string | null;
  period_precision: string;
  reporting_period: string;
  source: string;
  start_date: string | null;
};

type LeavePolicyRow = { id: string; name: string; annual_days: number; is_active: boolean };

type LeaveYearRow = {
  id: string;
  employee_id: string;
  year: number;
  policy_id: string;
  entitled_days: number;
  carried_forward_days: number;
  settled_days: number;
};

type LeavePeriodArgs = {
  p_leave_type: string;
  p_start_date: string;
  p_end_date: string;
  p_leave_days: number;
  p_notes?: string;
};

type LeaveBalanceRow = {
  annual_used_days: number | null;
  authorized_absence_days: number | null;
  available_days: number | null;
  bereavement_days: number | null;
  carried_forward_days: number | null;
  casual_used_days: number | null;
  deductible_used_days: number | null;
  employee_id: string | null;
  entitlement_id: string | null;
  entitled_days: number | null;
  is_overdrawn: boolean | null;
  marriage_days: number | null;
  non_deductible_days: number | null;
  policy_id: string | null;
  remaining_days: number | null;
  settled_days: number | null;
  sick_days: number | null;
  unauthorized_absence_days: number | null;
  work_injury_days: number | null;
  year: number | null;
};

type LeaveUsageRow = {
  employee_id: string | null;
  entry_count: number | null;
  leave_days: number | null;
  leave_type: string | null;
  leave_year: number | null;
  period_kind: string | null;
  reporting_period: string | null;
};

type OvertimeEntryRow = {
  applied_hourly_rate: number | null;
  employee_id: string | null;
  has_unrated_hours: boolean | null;
  hours: number | null;
  id: string | null;
  overtime_amount: number | null;
  work_date: string | null;
};

type OvertimeMonthRow = {
  employee_id: string | null;
  entry_count: number | null;
  has_unrated_hours: boolean | null;
  known_overtime_amount: number | null;
  reporting_month: string | null;
  reporting_year: number | null;
  total_hours: number | null;
  total_overtime_amount: number | null;
  unrated_hours: number | null;
};

type OvertimeYearRow = {
  employee_id: string | null;
  entry_count: number | null;
  has_unrated_hours: boolean | null;
  known_overtime_amount: number | null;
  reporting_year: number | null;
  total_hours: number | null;
  total_overtime_amount: number | null;
  unrated_hours: number | null;
};

type EmployeeDashboardRow = {
  annual_used_days: number | null;
  available_days: number | null;
  carried_forward_days: number | null;
  casual_used_days: number | null;
  current_hourly_rate: number | null;
  deductible_used_days: number | null;
  employee_code: string;
  employee_id: string;
  employee_profile_is_active: boolean | null;
  entitled_days: number | null;
  full_name: string;
  has_active_overtime_policy: boolean;
  has_employee_profile: boolean;
  has_leave_entitlement: boolean;
  is_active: boolean;
  is_overdrawn: boolean | null;
  job_title: string | null;
  leave_policy_id: string | null;
  month_has_unrated_hours: boolean;
  month_known_overtime_amount: number;
  month_overtime_entry_count: number;
  month_overtime_hours: number;
  month_total_overtime_amount: number | null;
  month_unrated_hours: number;
  non_deductible_days: number | null;
  overtime_policy_id: string | null;
  remaining_days: number | null;
  reporting_month: string;
  reporting_year: number;
  settled_days: number | null;
  year_has_unrated_hours: boolean;
  year_known_overtime_amount: number;
  year_overtime_entry_count: number;
  year_overtime_hours: number;
  year_total_overtime_amount: number | null;
  year_unrated_hours: number;
};

export type Database = {
  public: {
    Tables: {
      profiles: ReadTable<ProfileRow, [{
        foreignKeyName: "profiles_employee_id_fkey";
        columns: ["employee_id"];
        isOneToOne: true;
        referencedRelation: "employees";
        referencedColumns: ["id"];
      }]>;
      employees: Omit<ReadTable<EmployeeRow, [{
        foreignKeyName: "employees_overtime_policy_id_fkey";
        columns: ["overtime_policy_id"];
        isOneToOne: false;
        referencedRelation: "overtime_policies";
        referencedColumns: ["id"];
      }]>, "Insert" | "Update"> & { Insert: EmployeeInsert; Update: EmployeeEditableFields };
      overtime_policies: ReadTable<OvertimePolicyRow>;
      overtime_entries: ReadTable<OvertimeRecordRow, [{
        foreignKeyName: "overtime_entries_employee_id_fkey";
        columns: ["employee_id"];
        isOneToOne: false;
        referencedRelation: "employees";
        referencedColumns: ["id"];
      }]>;
      leave_policies: ReadTable<LeavePolicyRow>;
      import_history: ReadTable<{
        id: string; file_name: string; import_type: string; imported_at: string;
        imported_by: string | null; record_count: number; status: string;
      }>;
      employee_leave_years: ReadTable<LeaveYearRow, [{
        foreignKeyName: "employee_leave_years_employee_id_fkey";
        columns: ["employee_id"];
        isOneToOne: false;
        referencedRelation: "employees";
        referencedColumns: ["id"];
      }, {
        foreignKeyName: "employee_leave_years_policy_id_fkey";
        columns: ["policy_id"];
        isOneToOne: false;
        referencedRelation: "leave_policies";
        referencedColumns: ["id"];
      }]>;
      leave_entries: ReadTable<LeaveEntryRow, [{
        foreignKeyName: "leave_entries_employee_year_fk";
        columns: ["employee_id", "leave_year"];
        isOneToOne: false;
        referencedRelation: "employee_leave_years";
        referencedColumns: ["employee_id", "year"];
      }]>;
    };
    Views: {
      leave_balance_summary: { Row: LeaveBalanceRow; Relationships: [{
        foreignKeyName: "employee_leave_years_employee_id_fkey";
        columns: ["employee_id"];
        isOneToOne: false;
        referencedRelation: "employees";
        referencedColumns: ["id"];
      }] };
      leave_usage_by_period: ReadView<LeaveUsageRow>;
      overtime_entry_amounts: ReadView<OvertimeEntryRow>;
      overtime_monthly_summary: ReadView<OvertimeMonthRow>;
      overtime_yearly_summary: ReadView<OvertimeYearRow>;
    };
    Functions: {
      hr_dashboard_summary: { Args: { p_year: number; p_month: string; p_include_inactive: boolean }; Returns: Json };
      employee_dashboard_summary: {
        Args: { p_year: number; p_month: string; p_employee_id?: string };
        Returns: EmployeeDashboardRow[];
      };
      leave_policy_save: {
        Args: { p_policy_id: string | null; p_name: string; p_annual_days: number; p_is_active: boolean };
        Returns: LeavePolicyRow;
      };
      leave_assign_policy: {
        Args: { p_employee_ids: string[]; p_year: number; p_policy_id: string };
        Returns: LeaveYearRow[];
      };
      leave_update_year: {
        Args: { p_employee_id: string; p_year: number; p_carried_forward_days: number; p_settled_days: number; p_new_policy_id?: string };
        Returns: LeaveYearRow;
      };
      leave_create_records: { Args: LeavePeriodArgs & { p_employee_ids: string[] }; Returns: LeaveEntryRow[] };
      leave_edit_record: { Args: LeavePeriodArgs & { p_entry_id: string }; Returns: LeaveEntryRow[] };
      leave_cancel_record: { Args: { p_entry_id: string }; Returns: number };
      overtime_policy_save: {
        Args: { p_policy_id: string | null; p_name: string; p_hourly_rate: number; p_is_active: boolean };
        Returns: OvertimePolicyRow;
      };
      overtime_assign_policy: { Args: { p_employee_ids: string[]; p_policy_id: string | null }; Returns: EmployeeRow[] };
      overtime_create_records: { Args: OvertimeRecordArgs & { p_employee_ids: string[] }; Returns: OvertimeRecordRow[] };
      overtime_edit_record: { Args: OvertimeRecordArgs & { p_entry_id: string }; Returns: OvertimeRecordRow };
      overtime_cancel_record: { Args: { p_entry_id: string }; Returns: number };
      excel_import: {
        Args: { p_import_type: string; p_file_name: string; p_rows: Json; p_year?: number;
          p_month?: string; p_default_policy_id?: string; p_preview_token?: string };
        Returns: Json;
      };
      excel_reconcile_employees: { Args: { p_leave_rows: Json; p_overtime_rows: Json }; Returns: Json };
      excel_cancel_record: { Args: { p_import_type: string; p_entry_id: string }; Returns: number };
    };
  };
};
