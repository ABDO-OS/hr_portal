import { utils, write, type CellObject } from "xlsx";

export function syntheticWorkbook(rows: unknown[][], cells: Record<string, CellObject> = {}, sheetName = "اختبار") {
  const sheet = utils.aoa_to_sheet(rows);
  Object.assign(sheet, cells);
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, sheetName);
  const buffer: ArrayBuffer = write(workbook, { type: "array", bookType: "xlsx", compression: true });
  return buffer;
}

export function workbookFile(buffer: ArrayBuffer, name = "اختبار.xlsx") {
  const file = new File([buffer], name);
  Object.defineProperty(file, "arrayBuffer", { value: async () => buffer });
  return file;
}

export const employeeHeadings = ["employee_code", "full_name", "job_title"];
export const leaveHeadings = ["employee_code", "entitled_days", "carried_forward_days", "settled_days", "leave_type", "month", "leave_days", "total_leave_days", "full_name"];
export const overtimeHeadings = ["employee_code", "work_date", "hours", "applied_hourly_rate", "total_hours", "full_name"];
