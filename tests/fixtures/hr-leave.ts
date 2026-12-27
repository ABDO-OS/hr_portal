export const leaveYear = 2026;
export const leavePolicyId = "60000000-0000-4000-8000-000000000001";
export const nextPolicyId = "60000000-0000-4000-8000-000000000002";
export const groupId = "60000000-0000-4000-8000-000000000010";
export const firstEmployee = { id: "60000000-0000-4000-8000-000000000101", employee_code: "000A17", full_name: "أمينة عبد الرحمن محمود إبراهيم عبد العزيز أحمد الطويل", is_active: true };
export const nextEmployee = { id: "60000000-0000-4000-8000-000000000102", employee_code: "000B18", full_name: "باسل تجريبي", is_active: true };
export const inactiveEmployee = { id: "60000000-0000-4000-8000-000000000103", employee_code: "000C19", full_name: "موظف موقوف", is_active: false };
export const policy = { id: leavePolicyId, name: "سياسة تجريبية", annual_days: 30, is_active: true };
export const secondPolicy = { ...policy, id: nextPolicyId, name: "سياسة تجريبية ثانية", annual_days: 26.5 };
export const snapshot = { policy_id: leavePolicyId, carried_forward_days: -2.5, settled_days: 1, policy: { name: policy.name } };
export const annualBalance = {
  entitled_days: 30, available_days: 27.5, annual_used_days: 19.5, casual_used_days: 8, remaining_days: -1, is_overdrawn: true,
  sick_days: 1.5, work_injury_days: 2, authorized_absence_days: 3, unauthorized_absence_days: 4, marriage_days: 5, bereavement_days: 6,
};

export const firstSegment = {
  id: "60000000-0000-4000-8000-000000000201", employee_id: firstEmployee.id, leave_type: "annual", leave_year: leaveYear,
  reporting_period: "2026-12-01", period_precision: "date_range", start_date: "2026-12-30", end_date: "2026-12-31",
  leave_days: 2, source: "manual", notes: "ملاحظة اختبار", is_cancelled: false, manual_group_id: groupId,
};
export const nextSegment = {
  ...firstSegment, id: "60000000-0000-4000-8000-000000000202", leave_year: leaveYear + 1,
  reporting_period: "2027-01-01", start_date: "2027-01-01", end_date: "2027-01-02",
};
export const importedEntry = {
  ...firstSegment, id: "60000000-0000-4000-8000-000000000203", source: "excel", leave_type: "sick", period_precision: "year",
  reporting_period: "2026-01-01", start_date: null, end_date: null, leave_days: 10, manual_group_id: null, notes: null,
};
