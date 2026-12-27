export const zeroPolicy = { id: "70000000-0000-4000-8000-000000000001", name: "سياسة صفرية تجريبية", hourly_rate: 0, is_active: true };
export const paidPolicy = { id: "70000000-0000-4000-8000-000000000002", name: "سياسة ساعات تجريبية", hourly_rate: 27.5, is_active: true };
export const inactivePolicy = { id: "70000000-0000-4000-8000-000000000003", name: "سياسة موقوفة تجريبية", hourly_rate: 12, is_active: false };
export const first = {
  id: "70000000-0000-4000-8000-000000000101", employee_code: "000P01", full_name: "موظفة تجريبية باسم طويل لاختبار عرض البيانات",
  is_active: true, overtime_policy_id: zeroPolicy.id, policy: zeroPolicy,
};
export const second = {
  id: "70000000-0000-4000-8000-000000000102", employee_code: "000P02", full_name: "موظف تجريبي ثان", is_active: true,
  overtime_policy_id: paidPolicy.id, policy: paidPolicy,
};
export const missing = {
  id: "70000000-0000-4000-8000-000000000103", employee_code: "000P03", full_name: "موظف تجريبي بلا سياسة", is_active: true,
  overtime_policy_id: null, policy: null,
};
export const stopped = {
  id: "70000000-0000-4000-8000-000000000104", employee_code: "000P04", full_name: "موظف تجريبي غير نشط", is_active: false,
  overtime_policy_id: inactivePolicy.id, policy: inactivePolicy,
};
export const manual = {
  id: "70000000-0000-4000-8000-000000000201", employee_id: first.id, employee: first, work_date: "2026-12-18", hours: 2,
  overtime_policy_id: paidPolicy.id, applied_hourly_rate: 35, source: "manual", notes: "ملاحظة تجريبية", is_cancelled: false,
};
export const unknown = {
  ...manual, id: "70000000-0000-4000-8000-000000000202", employee_id: second.id, employee: second, work_date: "2026-12-16",
  hours: 1.25, overtime_policy_id: null, applied_hourly_rate: null, source: "excel", notes: null,
};
export const cancelled = { ...manual, id: "70000000-0000-4000-8000-000000000203", work_date: "2026-12-15", is_cancelled: true };
export const monthTotals = {
  entry_count: 2, total_hours: 3.25, known_overtime_amount: 70,
  total_overtime_amount: null, unrated_hours: 1.25, has_unrated_hours: true,
};
export const yearTotals = { ...monthTotals, entry_count: 3, total_hours: 5.25, known_overtime_amount: 140 };
