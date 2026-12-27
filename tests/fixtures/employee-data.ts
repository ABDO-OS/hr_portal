// Synthetic fixtures shared by the local integration and browser checks.
export const employeeId = "fixture-employee-a";
export const otherEmployeeId = "fixture-employee-b";
export const employeeName = "ليلى عبد الرحمن محمود إبراهيم عبد العزيز أحمد الطويل";
export const employeeCode = "QA-00أ17";
export const year = 2026;
export const month = "2026-12-01";

export const balance = {
  employee_id: employeeId, year, entitled_days: 30, carried_forward_days: 2.5,
  available_days: 32.5, annual_used_days: 15, casual_used_days: 3,
  deductible_used_days: 18, settled_days: 2, remaining_days: 12.5, is_overdrawn: false,
  sick_days: 3, work_injury_days: 0, authorized_absence_days: 1, unauthorized_absence_days: 0,
  marriage_days: 0, bereavement_days: 0, non_deductible_days: 4,
};

export const employee = {
  id: employeeId, full_name: employeeName, employee_code: employeeCode,
  job_title: "أخصائية دعم إداري", is_active: true, overtime_policies: { hourly_rate: 34, is_active: true },
};

export const dashboard = {
  employee_id: employeeId, employee_code: employeeCode, full_name: employeeName,
  job_title: employee.job_title, is_active: true, has_employee_profile: true, employee_profile_is_active: true,
  reporting_year: year, reporting_month: month, has_leave_entitlement: true, leave_policy_id: "fixture-leave-policy",
  entitled_days: balance.entitled_days, carried_forward_days: balance.carried_forward_days,
  settled_days: balance.settled_days, available_days: balance.available_days,
  annual_used_days: balance.annual_used_days, casual_used_days: balance.casual_used_days,
  deductible_used_days: balance.deductible_used_days, non_deductible_days: balance.non_deductible_days,
  remaining_days: balance.remaining_days, is_overdrawn: false, overtime_policy_id: "fixture-overtime-policy",
  current_hourly_rate: 34, has_active_overtime_policy: true, month_overtime_entry_count: 2,
  month_overtime_hours: 7.5, month_unrated_hours: 3.5,
  month_known_overtime_amount: 120, month_total_overtime_amount: null, month_has_unrated_hours: true,
  year_overtime_entry_count: 6, year_overtime_hours: 22.5, year_unrated_hours: 3.5,
  year_known_overtime_amount: 600, year_total_overtime_amount: null, year_has_unrated_hours: true,
};

export const leaveRows = [
  { id: "fixture-exact", employee_id: employeeId, leave_year: year, reporting_period: month, period_precision: "date_range",
    start_date: "2026-12-12", end_date: "2026-12-13", leave_type: "annual", leave_days: 2, is_cancelled: false },
  { id: "fixture-month", employee_id: employeeId, leave_year: year, reporting_period: month, period_precision: "month",
    start_date: null, end_date: null, leave_type: "casual", leave_days: 1, is_cancelled: false },
  { id: "fixture-year", employee_id: employeeId, leave_year: year, reporting_period: "2026-01-01", period_precision: "year",
    start_date: null, end_date: null, leave_type: "sick", leave_days: 3, is_cancelled: false },
];

export const usageRows = [
  { employee_id: employeeId, leave_year: year, reporting_period: month, period_kind: "month", leave_type: "annual", leave_days: 2, entry_count: 1 },
  { employee_id: employeeId, leave_year: year, reporting_period: "2026-01-01", period_kind: "year", leave_type: "sick", leave_days: 3, entry_count: 1 },
];

export const overtimeRows = [
  { id: "fixture-unrated", employee_id: employeeId, work_date: "2026-12-13", hours: 3.5,
    applied_hourly_rate: null, overtime_amount: null, has_unrated_hours: true },
  { id: "fixture-rated", employee_id: employeeId, work_date: "2026-12-12", hours: 4,
    applied_hourly_rate: 30, overtime_amount: 120, has_unrated_hours: false },
];

export const monthly = {
  employee_id: employeeId, reporting_year: year, reporting_month: month, entry_count: 2,
  total_hours: 7.5, known_overtime_amount: 120, total_overtime_amount: null, unrated_hours: 3.5, has_unrated_hours: true,
};

export const yearly = {
  employee_id: employeeId, reporting_year: year, entry_count: 6,
  total_hours: 22.5, known_overtime_amount: 600, total_overtime_amount: null, unrated_hours: 3.5, has_unrated_hours: true,
};
