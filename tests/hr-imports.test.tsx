import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";
import { hrEmployeeKeys } from "@/features/employees/hooks/useHREmployeeQueries";
import { importHistoryKey, refreshImportData } from "@/features/imports/hooks/import-cache";
import { hrLeaveKeys } from "@/features/leave/hooks/useHRLeave";
import { overtimeKeys } from "@/features/overtime/hooks/useHROvertime";
import type { Database } from "@/shared/types/database";
import { firstEmployee, importedEntry, policy } from "./fixtures/hr-leave";
import { first, manual, second, unknown } from "./fixtures/hr-overtime";
import { employeeHeadings, leaveHeadings, overtimeHeadings, syntheticWorkbook, workbookFile } from "./fixtures/import-workbooks";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://phase07-fixture.example.test", "sb_publishable_phase07_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "phase-07-fixture" },
    global: { fetch: network },
  }) };
});
vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));

const token = "0123456789abcdef0123456789abcdef";
const filename = "استيراد-اصطناعي.xlsx";
const code = "000S01";
const employeeName = "موظف اصطناعي للاستيراد";
const identity = { userId: "fixture-import-hr", accessToken: "fixture-import-access" };
const auth = vi.mocked(authApi!);
const employeeFile = syntheticWorkbook([employeeHeadings, [code, employeeName, "وظيفة اختبار"]]);
let listener: Parameters<AuthService["subscribe"]>[0];
let mode: "committed" | "blocked" | "stale_preview" | "no_changes" | "network_preview" | "network_commit";
let commitWait: Promise<void> | undefined;
let historyFails: boolean;
let cancelled: boolean;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function asUrl(input: Parameters<typeof fetch>[0]) {
  return new URL(input instanceof Request ? input.url : input);
}
function requests(endpoint: string) {
  return network.mock.calls.filter(([input]) => asUrl(input).pathname.endsWith("/" + endpoint));
}
function requestUrl(endpoint: string, index = 0) {
  const request = requests(endpoint)[index];
  if (!request) throw new Error(`Missing request to ${endpoint}`);
  return asUrl(request[0]);
}
function body(init?: RequestInit) { return JSON.parse(String(init?.body)); }
function writeRequests() { return requests("excel_import").filter(([, init]) => body(init).p_preview_token); }

async function fixture(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const url = asUrl(input);
  switch (url.pathname.split("/").at(-1)) {
    case "excel_import": {
      const payload = body(init);
      if (payload.p_preview_token) await commitWait;
      if (payload.p_preview_token ? mode === "network_commit" : mode === "network_preview") throw new TypeError("fixture offline");
      return json({
        status: mode === "blocked" ? "blocked" : payload.p_preview_token ? mode : "preview",
        import_type: payload.p_import_type, input_rows: payload.p_rows.length, would_insert: mode === "no_changes" || mode === "blocked" ? 0 : 1,
        would_skip: mode === "no_changes" ? 1 : 0, blocked_rows: mode === "blocked" ? 1 : 0,
        preview_token: mode === "blocked" ? null : token, import_id: mode === "committed" && payload.p_preview_token ? "fixture-batch" : null,
        rows: [{ row: 1, employee_code: payload.p_rows[0].employee_code,
          status: mode === "blocked" ? "blocked" : mode === "no_changes" ? "skip" : "insert",
          ...(mode === "blocked" ? { reason: "Overtime conflict with manual record; sensitive fixture" }
            : { inserted: mode === "no_changes" ? 0 : 1, skipped: mode === "no_changes" ? 1 : 0 }) }],
      });
    }
    case "excel_reconcile_employees": {
      const leave = body(init).p_leave_rows.length > 0;
      const employee = leave ? firstEmployee : second;
      return json({ rows: [{ code: employee.employee_code, status: leave ? "leave_only" : "overtime_only", employee_id: employee.id,
        database_name: employee.full_name, database_active: true, leave_name: leave ? employee.full_name : null,
        overtime_name: leave ? null : employeeName, leave_count: leave ? 1 : 0, overtime_count: leave ? 0 : 1 }], invalid_rows: [] });
    }
    case "import_history":
      if (historyFails) return json({ code: "PGRST000" }, 503);
      return json(url.searchParams.get("offset") === "20" ? [] : Array.from({ length: 21 }, (_, i) => ({
        id: "fixture-batch-" + i, file_name: filename, import_type: "employees", imported_by: i === 0 ? identity.userId : "fixture-other-actor",
        imported_at: "2026-12-16T18:30:00Z", record_count: 1, status: "succeeded",
      })));
    case "excel_cancel_record":
      if (![unknown.id, importedEntry.id].includes(body(init).p_entry_id)) return json({ code: "P0002" }, 404);
      cancelled = true;
      return json(1);
    case "overtime_entries": return json([manual, { ...unknown, is_cancelled: cancelled }]);
    case "leave_entries": return json([{ ...importedEntry, is_cancelled: cancelled, snapshot: { employee: firstEmployee } }]);
    case "overtime_entry_amounts": return json([]);
    case "employees": return json([first, second]);
    case "leave_policies": return json([policy]);
    default: return json([], 200);
  }
}

function visit(path = "/hr/imports") {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return userEvent.setup();
}
async function loadFile(user: ReturnType<typeof userEvent.setup>, buffer = employeeFile, name = filename) {
  fireEvent.change(await screen.findByLabelText("اختيار ملف Excel", { selector: "input" }), { target: { files: [workbookFile(buffer, name)] } });
  await waitFor(() => expect(screen.getByRole("button", { name: "قراءة البيانات والتحقق" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "قراءة البيانات والتحقق" }));
}
function previewButton() { return screen.getByRole("button", { name: "طلب معاينة الاستيراد" }); }
async function preview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(previewButton());
  await screen.findByRole("heading", { name: "معاينة الخادم" });
}
async function confirmButton(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "مراجعة التأكيد" }));
  const dialog = await screen.findByRole("alertdialog");
  return within(dialog).getByRole("button", { name: "تأكيد الاستيراد" });
}

beforeAll(async () => {
  await Promise.all([import("@/features/imports/pages/HRImportsPage"), import("@/features/overtime/pages/HROvertimePage")]);
});
beforeEach(() => {
  mode = "committed";
  commitWait = undefined;
  historyFails = false;
  cancelled = false;
  network.mockReset().mockImplementation(fixture);
  auth.restore.mockReset().mockResolvedValue({ ok: true, value: identity });
  auth.verify.mockReset().mockImplementation(async (session) => ({ ok: true,
    value: { status: "authorized", profile: { role: "hr", userId: session.userId } } }));
  auth.subscribe.mockReset().mockImplementation((callback) => { listener = callback; return () => undefined; });
});

describe("HR Excel workspace", () => {
  it("confirms the identical reviewed payload once and shows the persisted batch", async () => {
    const user = visit();
    await loadFile(user);
    await preview(user);
    expect(screen.getByText(employeeName)).toBeVisible();
    const reviewed = body(requests("excel_import")[0]?.[1]);
    expect(reviewed).toEqual({ p_import_type: "employees", p_file_name: filename,
      p_rows: [{ employee_code: code, full_name: employeeName, job_title: "وظيفة اختبار" }] });
    let release: () => void = () => undefined;
    commitWait = new Promise<void>((resolve) => { release = resolve; });
    const button = await confirmButton(user);
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    expect(body(writeRequests()[0]?.[1])).toEqual({ ...reviewed, p_preview_token: token });
    release();
    await screen.findByText("اكتمل الاستيراد.");
    expect(screen.queryByText(employeeName)).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "سجل الاستيراد" }));
    const history = await screen.findByRole("table", { name: "دفعات الاستيراد" });
    expect(within(history).getByText("أنت")).toBeVisible();
    expect(within(history).queryByText("fixture-other-actor")).not.toBeInTheDocument();
    expect(requestUrl("import_history").searchParams.get("order")).toBe("imported_at.desc,id.desc");
  });

  it("requires explicit identity review and explains a backend conflict with a manual record", async () => {
    mode = "blocked";
    const user = visit("/hr/imports?type=overtime");
    fireEvent.change(await screen.findByLabelText("شهر العمل الإضافي"), { target: { value: "2026-12" } });
    await loadFile(user, syntheticWorkbook([overtimeHeadings, [second.employee_code, "2026-12-16", 1, null, null, employeeName]]));
    await user.click(screen.getByRole("button", { name: "مطابقة أكواد الموظفين" }));
    await screen.findByText("اختلاف في الاسم");
    expect(previewButton()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "اعتماد كود النظام" }));
    await preview(user);
    expect(screen.getByText(/يتعارض الصف مع سجل نشط يدوي أو مستورد/u)).toBeVisible();
    expect(screen.queryByText(/sensitive fixture/u)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    const posted = body(requests("excel_import")[0]?.[1]);
    expect(posted.p_month).toBe("2026-12-01");
    expect(posted.p_rows).toEqual([{ employee_code: second.employee_code, work_date: "2026-12-16", hours: 1, applied_hourly_rate: null }]);
    await user.click(screen.getByRole("button", { name: "استبعاد من الدفعة" }));
    expect(previewButton()).toBeDisabled();
    expect(writeRequests()).toHaveLength(0);
  });

  it("invalidates review when the file changes and requires new review after stale confirmation", async () => {
    const user = visit();
    await loadFile(user);
    await preview(user);
    await loadFile(user, employeeFile, "استيراد-بديل.xlsx");
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    mode = "stale_preview";
    await preview(user);
    await user.click(await confirmButton(user));
    await screen.findByText("تغيّرت البيانات بعد المعاينة.");
    expect(screen.queryByText("اكتمل الاستيراد.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    expect(previewButton()).toBeEnabled();
    expect(body(writeRequests()[0]?.[1]).p_file_name).toBe("استيراد-بديل.xlsx");
  });

  it("reports identical existing records as no changes", async () => {
    mode = "no_changes";
    const user = visit();
    await loadFile(user);
    await preview(user);
    expect(screen.getByText("موجود بالفعل")).toBeVisible();
    await user.click(await confirmButton(user));
    await screen.findByText("البيانات المطابقة موجودة بالفعل.");
    expect(screen.queryByText("اكتمل الاستيراد.")).not.toBeInTheDocument();
  });

  it("requires history refresh and a fresh preview after an uncertain write", async () => {
    const user = visit();
    await loadFile(user);
    mode = "network_preview";
    await user.click(previewButton());
    await screen.findByText(/تعذّر إتمام الطلب/u);
    expect(requests("excel_import")).toHaveLength(1);
    mode = "network_commit";
    await preview(user);
    historyFails = true;
    await user.click(await confirmButton(user));
    await screen.findByText(/تعذّر تحديث سجل الاستيراد/u);
    expect(previewButton()).toBeDisabled();
    expect(writeRequests()).toHaveLength(1);
    historyFails = false;
    await user.click(screen.getByRole("button", { name: "تحديث السجل والبيانات" }));
    await screen.findByText(/تم تحديث السجل والبيانات/u);
    expect(previewButton()).toBeEnabled();
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    expect(requests("import_history")).toHaveLength(2);
  });

  it("uses date/type filters and stable page offsets for the history", async () => {
    const user = visit("/hr/imports?section=history&importType=employees&day=2026-12-16");
    await screen.findByRole("table", { name: "دفعات الاستيراد" });
    const first = requestUrl("import_history").searchParams;
    expect(first.get("import_type")).toBe("eq.employees");
    expect(first.getAll("imported_at")).toEqual(["gte.2026-12-15T22:00:00.000Z", "lt.2026-12-16T22:00:00.000Z"]);
    await user.click(screen.getByRole("button", { name: "التالي" }));
    await screen.findByText("لا توجد دفعات استيراد بهذه المرشحات.");
    expect(requestUrl("import_history", 1).searchParams.get("offset")).toBe("20");
  });

  it("clears the file and token on account changes and session expiry", async () => {
    const user = visit();
    await loadFile(user);
    await preview(user);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(employeeName);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(token);
    act(() => listener({ userId: "fixture-other-hr", accessToken: "fixture-other-access" }, false));
    await waitFor(() => expect(screen.queryByText(filename)).not.toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "قراءة البيانات والتحقق" })).toBeDisabled();
    await loadFile(user);
    await preview(user);
    act(() => listener(null, false));
    await waitFor(() => expect(screen.queryByText(filename)).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    expect(writeRequests()).toHaveLength(0);
  });

  it("denies employees direct access before loading import data", async () => {
    auth.verify.mockResolvedValue({ ok: true, value: { status: "authorized",
      profile: { role: "employee", userId: identity.userId, employeeId: first.id } } });
    visit("/hr/imports?section=history");
    await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" });
    expect(screen.queryByRole("link", { name: "سجل الاستيراد" })).not.toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });

  it("cancels only imported overtime, refreshes source data and links to replacement review", async () => {
    const user = visit("/hr/overtime?year=2026&month=12");
    const table = await screen.findByRole("table", { name: "سجل العمل الإضافي" });
    async function details(date: RegExp) {
      await user.click(within(within(table).getByRole("row", { name: date })).getByRole("button", { name: "عرض التفاصيل" }));
    }
    await details(/١٨ ديسمبر/u);
    expect(screen.queryByRole("button", { name: "إلغاء السجل المستورد" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    await details(/١٦ ديسمبر/u);
    await user.click(screen.getByRole("button", { name: "إلغاء السجل المستورد" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "تأكيد إلغاء السجل المستورد" }));
    const replacement = await screen.findByRole("link", { name: "معاينة الاستيراد البديل" });
    expect(replacement).toHaveAttribute("href", "/hr/imports?type=overtime");
    expect(body(requests("excel_cancel_record")[0]?.[1])).toEqual({ p_import_type: "overtime", p_entry_id: unknown.id });
    expect(requests("overtime_entries").length).toBeGreaterThan(1);
    expect(requests("excel_import")).toHaveLength(0);
  });

  it("requires year conflict acknowledgement and invalidates a leave preview after changing policy", async () => {
    const user = visit("/hr/imports?type=leave");
    fireEvent.change(await screen.findByLabelText("سنة الإجازات"), { target: { value: "2026" } });
    const buffer = syntheticWorkbook([leaveHeadings, [firstEmployee.employee_code, 20.5, -1.5, 0.25, "sick", null, 0.5, 0.5, firstEmployee.full_name]]);
    fireEvent.change(screen.getByLabelText("اختيار ملف Excel", { selector: "input" }), { target: { files: [workbookFile(buffer, "اختبار-2025.xlsx")] } });
    const acknowledge = await screen.findByRole("checkbox", { name: /أؤكد الفترة المحددة/u });
    expect(screen.getByRole("button", { name: "قراءة البيانات والتحقق" })).toBeDisabled();
    await user.click(acknowledge);
    const analyze = screen.getByRole("button", { name: "قراءة البيانات والتحقق" });
    await waitFor(() => expect(analyze).toBeEnabled());
    await user.click(analyze);
    await user.click(screen.getByRole("button", { name: "مطابقة أكواد الموظفين" }));
    await screen.findByRole("table", { name: "نتائج مطابقة الموظفين" });
    await preview(user);
    const select = screen.getByRole("combobox", { name: "سياسة الإجازات الافتراضية" });
    select.focus();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("option", { name: policy.name }));
    expect(screen.queryByRole("button", { name: "مراجعة التأكيد" })).not.toBeInTheDocument();
    await preview(user);
    expect(body(requests("excel_import")[1]?.[1])).toMatchObject({ p_year: 2026, p_default_policy_id: policy.id,
      p_rows: [{ employee_code: firstEmployee.employee_code, carried_forward_days: -1.5, usage: [{ month: null, leave_days: 0.5 }] }] });
  });

  it("cancels a single eligible imported leave entry and keeps its reporting precision", async () => {
    const user = visit("/hr/leave?section=history&year=2026&source=excel");
    const table = await screen.findByRole("table", { name: "سجل الإجازات" });
    expect(within(table).getByText("سنة ٢٠٢٦")).toBeVisible();
    await user.click(within(table).getByRole("button", { name: "عرض التفاصيل" }));
    await user.click(screen.getByRole("button", { name: "إلغاء السجل المستورد" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "تأكيد إلغاء السجل المستورد" }));
    expect(await screen.findByRole("link", { name: "معاينة الاستيراد البديل" })).toHaveAttribute("href", "/hr/imports?type=leave");
    expect(body(requests("excel_cancel_record")[0]?.[1])).toEqual({ p_import_type: "leave", p_entry_id: importedEntry.id });
    expect(requests("leave_cancel_record")).toHaveLength(0);
  });

  it("invalidates affected query families without touching unrelated areas", async () => {
    const cache = new QueryClient();
    const invalidates = vi.spyOn(cache, "invalidateQueries");
    await refreshImportData(cache, identity.userId, "leave");
    const keys = invalidates.mock.calls.map(([filter]) => filter?.queryKey);
    expect(keys).toContainEqual(importHistoryKey(identity.userId));
    expect(keys).toContainEqual(hrLeaveKeys.records(identity.userId));
    expect(keys).toContainEqual(hrLeaveKeys.balances(identity.userId));
    expect(keys).toContainEqual([...hrEmployeeKeys.root(identity.userId), "details"]);
    expect(keys).not.toContainEqual(overtimeKeys.records(identity.userId));
    cache.clear();
  });
});
