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
};

type LeaveEntryRow = {
  employee_id: string;
  end_date: string | null;
  id: string;
  is_cancelled: boolean;
  leave_days: number;
  leave_type: string;
  leave_year: number;
  period_precision: string;
  reporting_period: string;
  start_date: string | null;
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
  entitled_days: number | null;
  is_overdrawn: boolean | null;
  marriage_days: number | null;
  non_deductible_days: number | null;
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
      leave_entries: ReadTable<LeaveEntryRow>;
    };
    Views: {
      leave_balance_summary: ReadView<LeaveBalanceRow>;
      leave_usage_by_period: ReadView<LeaveUsageRow>;
      overtime_entry_amounts: ReadView<OvertimeEntryRow>;
      overtime_monthly_summary: ReadView<OvertimeMonthRow>;
      overtime_yearly_summary: ReadView<OvertimeYearRow>;
    };
    Functions: {
      employee_dashboard_summary: {
        Args: { p_year: number; p_month: string; p_employee_id?: string };
        Returns: EmployeeDashboardRow[];
      };
    };
  };
};
