import { isLeaveType } from "@/features/employee/leave-types";
import { employeeUuid } from "@/features/employees/validation";
import { decimalValue, isDateOnly } from "@/shared/lib/input-validation";
import type { FileSettings, Identity, ImportType, LeaveImportRow, SourceIssue, SourceItem } from "./types";
import type { Cell, Grid } from "./workbook";
import { WorkbookError } from "./workbook-limits";

export const workbookColumns = {
  employees: { required: ["employee_code", "full_name"], optional: ["job_title"] },
  leave: { required: ["employee_code", "entitled_days", "carried_forward_days", "settled_days"],
    optional: ["full_name", "job_title", "policy_id", "leave_type", "month", "leave_days", "total_leave_days"] },
  overtime: { required: ["employee_code", "work_date", "hours"],
    optional: ["full_name", "job_title", "applied_hourly_rate", "total_hours"] },
} as const;

const blank = (cell?: Cell) => !cell?.uncached && (cell?.value === undefined || cell.value === null || cell.value === "");
const cleanText = (value: string) => value.trim().replace(/\s+/gu, " ");

function headerMap(grid: Grid, required: readonly string[], allowed?: readonly string[]) {
  const map = new Map<string, number>();
  grid[0]?.forEach((cell, index) => {
    if (blank(cell)) return;
    if (typeof cell?.value !== "string" || cell.uncached) throw new WorkbookError("يجب أن تكون عناوين الأعمدة نصية في الصف الأول.");
    const name = cell.value.trim();
    if (map.has(name)) throw new WorkbookError("تكرر أحد عناوين الأعمدة في الصف الأول.");
    if (allowed && !allowed.includes(name)) throw new WorkbookError("تحتوي الورقة على أعمدة غير مدعومة. راجع صيغة الأعمدة المطبّعة.");
    map.set(name, index);
  });
  if (required.some((name) => !map.has(name))) throw new WorkbookError(`الأعمدة الإلزامية لهذه الصيغة هي ${required.join(" · ")}.`);
  return map;
}

function codeFrom(cell?: Cell) {
  const value = cell?.value;
  const literal = typeof value === "string" ? value
    : typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && /^0{2,}$/u.test(cell?.format ?? "")
      && /^\d+$/u.test(cell?.text ?? "") ? cell?.text : undefined;
  const code = literal?.replace(/^ +| +$/gu, "");
  return code && [...code].length <= 100 && !/[\p{Cc}]/u.test(code) ? code : null;
}

function rowIdentity(get: (key: string) => Cell | undefined) {
  const code = codeFrom(get("employee_code"));
  const rawName = get("full_name")?.value;
  const rawTitle = get("job_title")?.value;
  const name = typeof rawName === "string" ? cleanText(rawName) : undefined;
  const title = typeof rawTitle === "string" ? cleanText(rawTitle) : undefined;
  if (!code) throw new WorkbookError("كود الموظف غير صالح. استخدم نصًا أو تنسيق أصفار صريحًا للحفاظ على الأصفار البادئة.");
  if ((!blank(get("full_name")) && name === undefined) || (name && [...name].length > 250)
      || (!blank(get("job_title")) && title === undefined) || (title && [...title].length > 250)) {
    throw new WorkbookError("اسم الموظف والمسمى الوظيفي يقبلان نصًا حتى ٢٥٠ حرفًا.");
  }
  return { employee_code: code, ...(name && { full_name: name }), ...(title && { job_title: title }) };
}

function dayCount(year: number, month: number | null) {
  if (month !== null) return new Date(Date.UTC(year, month, 0)).getUTCDate();
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
}

function numberFrom(cell: Cell | undefined, label: string, min: number, max: number) {
  const raw = cell?.value;
  const value = !cell?.date && (typeof raw === "string" || typeof raw === "number")
    ? decimalValue(String(raw), min, max) : null;
  if (value === null) throw new WorkbookError(`قيمة «${label}» خارج المجال أو تتجاوز منزلتين عشريتين.`);
  return value;
}

export function normalizeSheet(grid: Grid, settings: FileSettings, excluded: ReadonlySet<number> = new Set()) {
  const { type, year, month } = settings;
  const { required, optional } = workbookColumns[type];
  const header = headerMap(grid, required, [...required, ...optional]);
  const usageKeys = ["leave_type", "month", "leave_days"];
  if (type === "leave" && usageKeys.some((key) => header.has(key)) && !usageKeys.every((key) => header.has(key))) {
    throw new WorkbookError("أعمدة استخدام الإجازات يجب أن تظهر معًا: leave_type وmonth وleave_days.");
  }

  const issues: SourceIssue[] = [];
  const items = new Map<string, SourceItem>();
  const seenIdentities = new Map<string, Identity>();
  const totals = new Map<string, { expected?: number; actual: number; row: number }>();
  let sourceCount = 0;

  function updateTotal(code: string, row: number, actual: number, expected?: number) {
    const previous = totals.get(code);
    if (expected !== undefined && previous?.expected !== undefined && expected !== previous.expected) {
      throw new WorkbookError("إجماليات المصدر لهذا الموظف غير متسقة.");
    }
    totals.set(code, { row: previous?.expected !== undefined ? previous.row : row,
      actual: (previous?.actual ?? 0) + Math.round(actual * 100), expected: expected ?? previous?.expected });
  }

  grid.slice(1).forEach((cells, index) => {
    const row = index + 2;
    if (cells.every(blank)) return;
    sourceCount++;
    if (excluded.has(row)) return;
    try {
      const get = (key: string) => cells[header.get(key) ?? -1];
      if (cells.some((cell) => cell?.uncached)) throw new WorkbookError("إحدى الخلايا تحتوي على خطأ أو صيغة بلا نتيجة محفوظة.");
      if (cells.some((cell, col) => !blank(cell) && blank(grid[0]?.[col]))) throw new WorkbookError("توجد بيانات أسفل عمود بلا عنوان.");
      const identity = rowIdentity(get);
      const employee_code = identity.employee_code;
      const previousIdentity = seenIdentities.get(employee_code);
      if (previousIdentity && (["full_name", "job_title"] as const).some((key) =>
        identity[key] && previousIdentity[key] && identity[key] !== previousIdentity[key])) {
        throw new WorkbookError("تختلف بيانات الاسم أو المسمى الوظيفي للكود نفسه.");
      }
      const mergedIdentity = { ...previousIdentity, ...identity };
      seenIdentities.set(employee_code, mergedIdentity);

      if (type === "employees") {
        if (!identity.full_name) throw new WorkbookError("الاسم الكامل مطلوب.");
        if (items.has(employee_code)) throw new WorkbookError("كود الموظف مكرر في الورقة.");
        items.set(employee_code, { identity, sourceRows: [row], row: {
          employee_code, full_name: identity.full_name, job_title: identity.job_title ?? null,
        } });
      } else if (type === "leave") {
        const parsed: LeaveImportRow = {
          employee_code,
          entitled_days: numberFrom(get("entitled_days"), "الاستحقاق", 0, 366),
          carried_forward_days: numberFrom(get("carried_forward_days"), "المرحّل", -999999.99, 999999.99),
          settled_days: numberFrom(get("settled_days"), "الأيام المسوّاة", 0, 999999.99),
          usage: [],
        };
        if (!blank(get("policy_id"))) {
          const value = get("policy_id")?.value;
          if (typeof value !== "string" || !employeeUuid.test(value.trim())) throw new WorkbookError("معرّف سياسة الإجازات غير صالح.");
          parsed.policy_id = value.trim().toLowerCase();
        }
        if (usageKeys.some((key) => !blank(get(key)))) {
          const kind = get("leave_type")?.value;
          const leave_type = typeof kind === "string" ? kind.trim() : "";
          if (!isLeaveType(leave_type)) throw new WorkbookError("نوع الإجازة غير مدعوم.");
          const rawMonth = get("month")?.value;
          const period = blank(get("month")) || rawMonth === "null" ? null : numberFrom(get("month"), "الشهر", 1, 12);
          if (period !== null && !Number.isInteger(period)) throw new WorkbookError("أدخل رقم شهر صحيحًا من ١ إلى ١٢.");
          parsed.usage.push({ leave_type, month: period, leave_days: numberFrom(get("leave_days"), "الأيام المستخدمة", 0.01, dayCount(year, period)) });
        }
        const previous = items.get(employee_code);
        if (previous && "usage" in previous.row) {
          const existing = previous.row;
          if (existing.entitled_days !== parsed.entitled_days || existing.carried_forward_days !== parsed.carried_forward_days ||
              existing.settled_days !== parsed.settled_days || existing.policy_id !== parsed.policy_id) {
            throw new WorkbookError("أرقام الاستحقاق أو السياسة تختلف لصفوف الموظف نفسه.");
          }
          if (!parsed.usage.length && !existing.usage.length) throw new WorkbookError("صف استحقاق الموظف مكرر.");
          for (const usage of parsed.usage) {
            if (existing.usage.some((item) => item.leave_type === usage.leave_type &&
                (item.month === null || usage.month === null || item.month === usage.month))) {
              throw new WorkbookError("يتكرر نوع الإجازة والفترة أو يتداخل إجمالي سنوي مع شهر للنوع نفسه.");
            }
          }
          if (existing.usage.length + parsed.usage.length > 96) throw new WorkbookError("الحد الأقصى ٩٦ بند استخدام لكل موظف.");
          const expected = blank(get("total_leave_days")) ? undefined : numberFrom(get("total_leave_days"), "إجمالي المصدر", 0, 35136);
          updateTotal(employee_code, row, parsed.usage[0]?.leave_days ?? 0, expected);
          items.set(employee_code, { identity: mergedIdentity, sourceRows: [...previous.sourceRows, row],
            row: { ...existing, usage: [...existing.usage, ...parsed.usage] } });
        } else {
          const expected = blank(get("total_leave_days")) ? undefined : numberFrom(get("total_leave_days"), "إجمالي المصدر", 0, 35136);
          updateTotal(employee_code, row, parsed.usage[0]?.leave_days ?? 0, expected);
          items.set(employee_code, { identity: mergedIdentity, sourceRows: [row], row: parsed });
        }
      } else {
        const workDate = get("work_date");
        const date = workDate?.date ?? workDate?.value;
        if (typeof date !== "string" || !isDateOnly(date)) throw new WorkbookError("استخدم تاريخ Excel فعليًا أو تاريخًا ميلاديًا بصيغة YYYY-MM-DD.");
        const hours = numberFrom(get("hours"), "الساعات", 0, 24);
        const rate = blank(get("applied_hourly_rate")) ? null : numberFrom(get("applied_hourly_rate"), "السعر التاريخي", 0, 9999999999.99);
        const key = JSON.stringify([employee_code, date]);
        if (items.has(key)) throw new WorkbookError("يتكرر كود الموظف وتاريخ العمل.");
        const expected = blank(get("total_hours")) ? undefined : numberFrom(get("total_hours"), "إجمالي المصدر", 0, 240000);
        updateTotal(employee_code, row, hours, expected);
        if (date.slice(0, 7) !== month.slice(0, 7)) {
          issues.push({ row, kind: "warning", message: "تاريخ العمل خارج الشهر المحدد. الصف مستبعد من الدفعة." });
          return;
        }
        items.set(key, { identity: mergedIdentity, sourceRows: [row], row: {
          employee_code, work_date: date, hours, applied_hourly_rate: rate,
        } });
      }
    } catch (error) {
      if (!(error instanceof WorkbookError)) throw error;
      issues.push({ row, kind: "error", message: error.message });
    }
  });

  for (const total of totals.values()) {
    if (total.expected !== undefined && Math.round(total.expected * 100) !== total.actual) {
      issues.push({ row: total.row, kind: "warning", message: "إجمالي المصدر لهذا الموظف لا يطابق مجموع الصفوف المقروءة. راجع الإجمالي قبل المتابعة." });
    }
  }

  return { items: [...items.values()].map((item) => ({ ...item, identity: seenIdentities.get(item.row.employee_code) ?? item.identity })),
    issues, sourceCount };
}

export function comparisonIdentities(grid: Grid) {
  const header = headerMap(grid, ["employee_code"]);
  const unique = new Map<string, Identity>();
  const invalidSourceRows: number[] = [];
  grid.slice(1).forEach((cells, i) => {
    if (cells.every(blank)) return;
    try {
      const get = (key: string) => cells[header.get(key) ?? -1];
      if (["employee_code", "full_name", "job_title"].some((name) => get(name)?.uncached)) throw new WorkbookError("صيغة غير مقروءة.");
      const identity = rowIdentity(get);
      const key = JSON.stringify(identity);
      unique.set(key, identity);
    } catch (error) {
      if (!(error instanceof WorkbookError)) throw error;
      invalidSourceRows.push(i + 2);
    }
  });
  return { identities: [...unique.values()], invalidSourceRows };
}

export function yearHints(file: string, sheet: string, selected: string) {
  const years = new Set([`${file} ${sheet}`, selected].flatMap((value) =>
    [...value.matchAll(/(?<!\d)(?:19|20|21)\d{2}(?!\d)/gu)].map(([year]) => year)));
  return years.size > 1 ? [...years].sort() : [];
}

export function normalizedHeaders(type: ImportType) {
  return [...workbookColumns[type].required, ...workbookColumns[type].optional];
}
