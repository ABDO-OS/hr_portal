export const employeeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export const employeeBatchLimit = 500;

export function validEmployeeIds(ids: readonly string[]) {
  return ids.length > 0 && ids.length <= employeeBatchLimit
    && new Set(ids.map((id) => id.toLowerCase())).size === ids.length && ids.every((id) => employeeUuid.test(id));
}

export function validateEmployee(values: { employee_code: string; full_name: string }, creating: boolean) {
  return {
    employee_code: creating && !values.employee_code.trim() ? "أدخل كود الموظف." : undefined,
    full_name: !values.full_name.trim() ? "أدخل الاسم الكامل." : undefined,
  };
}

export function validatePassword(password: string, confirmation: string) {
  const passwordError = password.length < 12
    ? "أدخل ١٢ حرفًا على الأقل."
    : new TextEncoder().encode(password).length > 72 ? "يجب ألا تتجاوز كلمة المرور ٧٢ بايت." : undefined;
  return {
    password: passwordError,
    confirmation: !confirmation ? "أكّد كلمة المرور." : confirmation !== password ? "كلمتا المرور غير متطابقتين." : undefined,
  };
}
