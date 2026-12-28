import { describe, expect, it } from "vitest";
import { importLimitError, parseImportResult, reconciliationLimitError } from "@/features/imports/contract";
import { readWorkbook } from "@/features/imports/file-reader";
import { comparisonIdentities, normalizeSheet, yearHints } from "@/features/imports/normalize";
import type { FileSettings, ImportPayload, ImportType } from "@/features/imports/types";
import { validateFile, workbookLimit } from "@/features/imports/workbook-limits";
import { employeeHeadings, leaveHeadings, overtimeHeadings, syntheticWorkbook, workbookFile } from "./fixtures/import-workbooks";

const settings = (type: ImportType): FileSettings => ({ type, year: 2026, month: "2026-12-01", policyId: "" });
const read = (file: File) => readWorkbook(file, new AbortController().signal);

async function sheet(rows: unknown[][], cells?: Parameters<typeof syntheticWorkbook>[1]) {
  const workbook = await read(workbookFile(syntheticWorkbook(rows, cells)));
  return workbook.sheet("اختبار");
}

describe("normalized Excel workbooks", () => {
  it("preserves text and explicitly padded numeric employee codes", async () => {
    const grid = await sheet([employeeHeadings, [" 0001 ", "اسم تجريبي", "مسمى تجريبي"], [2, "اسم اصطناعي"],
      ["\u00a00003", "اسم اصطناعي ثالث"]], {
      A3: { v: 2, t: "n", z: "0000" },
    });
    const result = normalizeSheet(grid, settings("employees"));
    expect(result.issues).toEqual([]);
    expect(result.items.map((item) => item.row)).toEqual([
      { employee_code: "0001", full_name: "اسم تجريبي", job_title: "مسمى تجريبي" },
      { employee_code: "0002", full_name: "اسم اصطناعي", job_title: null },
      { employee_code: "\u00a00003", full_name: "اسم اصطناعي ثالث", job_title: null },
    ]);
  });

  it("preserves signed carry, fractions, and annual-only leave without creating dates", async () => {
    const grid = await sheet([leaveHeadings,
      ["0001", 20.25, -1.75, 0.5, "annual", 2, 0.75, 2.25, "اسم تجريبي"],
      ["0001", 20.25, -1.75, 0.5, "casual", 2, 0.5, 2.25, "اسم تجريبي"],
      ["0001", 20.25, -1.75, 0.5, "sick", null, 1, 2.25, "اسم تجريبي"]]);
    const result = normalizeSheet(grid, settings("leave"));
    expect(result.issues).toEqual([]);
    expect(result.items[0]).toMatchObject({ sourceRows: [2, 3, 4], row: {
      employee_code: "0001", entitled_days: 20.25, carried_forward_days: -1.75, settled_days: 0.5,
      usage: [{ leave_type: "annual", month: 2, leave_days: 0.75 }, { leave_type: "casual", month: 2, leave_days: 0.5 },
        { leave_type: "sick", month: null, leave_days: 1 }],
    } });
    expect(yearHints("ترك 2025.xlsx", "رصيد 2026", "2026")).toEqual(["2025", "2026"]);
  });

  it("reads Excel dates, preserves zero and unknown rates, and reports out-of-period work", async () => {
    const grid = await sheet([overtimeHeadings,
      ["0001", "2026-12-01", 2.25, null, 5], ["0001", "2026-12-02", 1.75, 0, 5],
      ["0001", "2027-01-01", 1, 10, 5]], { B2: { v: 46357, t: "n", z: "yyyy-mm-dd" } });
    const result = normalizeSheet(grid, settings("overtime"));
    expect(result.items.map(({ row }) => row)).toEqual([
      { employee_code: "0001", work_date: "2026-12-01", hours: 2.25, applied_hourly_rate: null },
      { employee_code: "0001", work_date: "2026-12-02", hours: 1.75, applied_hourly_rate: 0 },
    ]);
    expect(result.issues).toEqual([expect.objectContaining({ row: 4, kind: "warning" })]);
  });

  it("reports invalid dates, precision, out-of-range hours, duplicates and mismatched source totals", async () => {
    const grid = await sheet([overtimeHeadings, ["0001", "2026-02-30", 1], ["0001", "2026-12-01", 2.125],
      ["0001", "2026-12-01", 25], ["0001", "2026-12-01", 2, null, 3], ["0001", "2026-12-01", 2]]);
    const { items, issues } = normalizeSheet(grid, settings("overtime"));
    expect(items).toHaveLength(1);
    expect(issues.map(({ kind, row }) => [kind, row])).toEqual([["error", 2], ["error", 3], ["error", 4], ["error", 6], ["warning", 5]]);
  });

  it("reports duplicate codes, differing identity details, and formulas without a cached value", async () => {
    const grid = await sheet([employeeHeadings, ["0001", "اسم اصطناعي"], ["0001", "اسم اصطناعي"], ["0001", "اسم مختلف"],
      ["0002", "اسم اصطناعي", 1], [3, "كود بلا تنسيق"]], { C5: { f: "1+1", t: "n" } });
    const result = normalizeSheet(grid, settings("employees"));
    expect(result.items).toHaveLength(1);
    expect(result.issues.map((issue) => issue.message)).toEqual([
      expect.stringContaining("مكرر"), expect.stringContaining("تختلف"), expect.stringContaining("صيغة"), expect.stringContaining("كود الموظف"),
    ]);
    const matches = comparisonIdentities(grid);
    expect(matches.identities.map(({ employee_code, full_name }) => [employee_code, full_name])).toEqual([
      ["0001", "اسم اصطناعي"], ["0001", "اسم مختلف"],
    ]);
    expect(matches.invalidSourceRows).toEqual([5, 6]);
  });

  it("rejects unsupported, missing and partial headers", async () => {
    const legacy = await sheet([["الاسم", "عام 2026", "يناير"], ["اسم اصطناعي", 25, 2]]);
    const missing = await sheet([["employee_code"], ["0001"]]);
    const partial = await sheet([[...leaveHeadings.slice(0, 5)], ["0001", 1, 0, 0, "annual"]]);
    expect(() => normalizeSheet(legacy, settings("leave"))).toThrow("غير مدعومة");
    expect(() => normalizeSheet(missing, settings("employees"))).toThrow("الإلزامية");
    expect(() => normalizeSheet(partial, settings("leave"))).toThrow("معًا");
  });

  it("rejects other file types, corrupt workbooks, and oversized input", async () => {
    const buffer = syntheticWorkbook([employeeHeadings]);
    await expect(read(workbookFile(buffer, "اختبار.xls"))).rejects.toThrow(".xlsx");
    await expect(read(workbookFile(new Uint8Array([1, 2, 3]).buffer))).rejects.toThrow("قراءة");
    expect(() => validateFile({ name: "اختبار.xlsx", size: workbookLimit + 1 })).toThrow("ميبيبايت");
  });

  it("checks row and byte limits and rejects invalid preview tokens", () => {
    const row = { employee_code: "0001", full_name: "اختبار" };
    const payload: ImportPayload = { p_import_type: "employees", p_file_name: "اختبار.xlsx", p_rows: [row] };
    expect(importLimitError(payload)).toBeNull();
    expect(importLimitError({ ...payload, p_rows: [] })).toContain("صف");
    expect(importLimitError({ ...payload, p_rows: Array(10001).fill(row) })).toContain("صف");
    expect(importLimitError({ ...payload, p_rows: Array(10000).fill({
      ...row, full_name: "ج".repeat(250), job_title: "ت".repeat(250),
    }) })).toContain("ثمانية");
    expect(reconciliationLimitError(Array(5000).fill(row), [])).toBeNull();
    expect(reconciliationLimitError([], Array(5001).fill(row))).toContain("٥٬٠٠٠");
    expect(() => parseImportResult({ status: "preview", import_type: "employees", input_rows: 1, would_insert: 1,
      would_skip: 0, blocked_rows: 0, preview_token: "invalid", rows: [{ row: 1, status: "insert", inserted: 1, skipped: 0 }] }, payload)).toThrow();
  });
});
