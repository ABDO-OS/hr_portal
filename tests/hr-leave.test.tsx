import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import { performLeaveCommand } from "@/features/leave/api/leave-api";
import { leaveError } from "@/features/leave/feedback";
import { balanceAdjustmentLimit, calendarSpan, decimalDays, validateLeaveEntry, validEmployeeIds } from "@/features/leave/validation";
import { leaveLabels } from "@/features/employee/leave-types";
import { DataRequestError } from "@/shared/lib/data-request-error";
import type { Database } from "@/shared/types/database";
import { dashboard } from "./fixtures/employee-data";
import {
  annualBalance, firstEmployee, firstSegment, groupId, importedEntry, inactiveEmployee, nextEmployee, nextSegment,
  policy, secondPolicy, snapshot,
} from "./fixtures/hr-leave";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://phase05-fixture.example.test", "sb_publishable_phase05_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "phase-05-fixture" },
    global: { fetch: network },
  }) };
});

vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));

const identity = { userId: "fixture-leave-hr", accessToken: "fixture-leave-hr-token" };
const service = vi.mocked(authApi!);
const workspace = "/hr/leave?year=2026";
let policies: (typeof policy)[];
let hasSnapshot: Set<string>;
let history: (typeof firstSegment | typeof importedEntry)[];
let balance: typeof annualBalance;
let failure: { endpoint: string; code: string; status: number; message?: string } | undefined;
let pageMode: boolean;

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...extraHeaders } });
}

function url(input: Parameters<typeof fetch>[0]) {
  return new URL(input instanceof Request ? input.url : input);
}

const requests = (name: string) => network.mock.calls.filter(([input]) => url(input).pathname.endsWith("/" + name));
const payload = (init?: RequestInit) => JSON.parse(String(init?.body));

async function fixture(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const { pathname, searchParams: params } = url(input);
  const endpoint = pathname.split("/").at(-1);
  if (failure && endpoint === failure.endpoint) return json({ code: failure.code, message: failure.message ?? "private fixture" }, failure.status);
  switch (endpoint) {
    case "leave_policies": return json(policies);
    case "employee_dashboard_summary": return json([{
      ...dashboard, ...firstEmployee, employee_id: firstEmployee.id,
      leave_policy_id: policy.id, has_leave_entitlement: hasSnapshot.has(firstEmployee.id),
    }]);
    case "employees": {
      if (params.get("id") === `eq.${firstEmployee.id}` && !params.has("snapshot.year")) return json([firstEmployee]);
      const people = params.get("is_active") === "eq.true"
        ? [firstEmployee, nextEmployee] : [firstEmployee, nextEmployee, inactiveEmployee];
      if (!params.has("snapshot.year")) return json(people);
      if (params.get("select")?.includes("employee_leave_years()")) {
        const eligible = people.filter((person) => !hasSnapshot.has(person.id));
        return json(eligible, 200, { "Content-Range": `0-${eligible.length - 1}/${eligible.length}` });
      }
      let rows = people.map((person) => ({
        ...person,
        snapshot: hasSnapshot.has(person.id) ? [snapshot] : [],
        balance: hasSnapshot.has(person.id) ? [balance] : [],
      }));
      if (params.get("snapshot") === "is.null") rows = rows.filter((row) => !row.snapshot.length);
      if (params.get("balance") === "not.is.null") rows = rows.filter((row) => row.balance[0]?.is_overdrawn);
      if (pageMode) {
        if (params.get("offset") === "20") rows = rows.filter((row) => row.id === nextEmployee.id);
        else rows = [
          rows.find((row) => row.id === firstEmployee.id)!,
          ...Array.from({ length: 20 }, (_, index) => ({
            ...nextEmployee, snapshot: [], balance: [],
            full_name: `صف اختباري ${index}`, id: `60000000-0000-4000-8000-${String(400 + index).padStart(12, "0")}`,
          })),
        ];
      }
      return json(rows);
    }
    case "leave_entries": {
      const cancelled = params.get("is_cancelled");
      if (params.get("manual_group_id") === `eq.${groupId}`) return json(history.filter((row) =>
        row.manual_group_id === groupId && `eq.${row.is_cancelled}` === cancelled));
      return json(history.filter((row) =>
        row.leave_year === Number(params.get("leave_year")?.slice(3))
        && (!cancelled || `eq.${row.is_cancelled}` === cancelled)
        && (!params.has("source") || `eq.${row.source}` === params.get("source")))
        .map((row) => ({ ...row, snapshot: { employee: firstEmployee } })));
    }
    case "leave_usage_by_period": return json([
      { reporting_period: "2026-01-01", period_kind: "year", leave_type: "sick", leave_days: 10 },
    ]);
    case "leave_policy_save": {
      const body = payload(init);
      const changed = { id: body.p_policy_id ?? "test-created-policy", name: body.p_name, annual_days: body.p_annual_days, is_active: body.p_is_active };
      policies = [...policies.filter(({ id }) => id !== changed.id), changed];
      return json(changed);
    }
    case "leave_assign_policy": {
      const body = payload(init);
      for (const id of body.p_employee_ids) {
        if (id === inactiveEmployee.id) return json({ code: "22023", message: "private fixture" }, 400);
        if (hasSnapshot.has(id)) return json({ code: "23505", message: "private fixture" }, 409);
      }
      for (const id of body.p_employee_ids) hasSnapshot.add(id);
      return json([{ id: "fixture-year-result" }]);
    }
    case "leave_update_year": return json({ id: "fixture-year-result", ...payload(init) });
    case "leave_create_records": return json([{ id: firstSegment.id }]);
    case "leave_edit_record": return json([{ id: firstSegment.id }]);
    case "leave_cancel_record":
      history = history.map((row) => row.manual_group_id === groupId ? { ...row, is_cancelled: true } : row);
      return json(2);
    default: throw new Error("Unexpected fixture endpoint");
  }
}

function renderAt(path: string) {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return userEvent.setup();
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string, scope: HTMLElement = document.body) {
  const select = await within(scope).findByRole("combobox", { name: label }, { timeout: 4000 });
  select.focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: option }, { timeout: 4000 }));
}

function firstTable(name: string) {
  return screen.findByRole("table", { name }, { timeout: 4000 });
}

beforeEach(() => {
  network.mockReset().mockImplementation(fixture);
  vi.mocked(service.restore).mockReset().mockResolvedValue({ ok: true, value: identity });
  vi.mocked(service.verify).mockReset().mockResolvedValue({ ok: true, value: { status: "authorized", profile: { role: "hr", userId: identity.userId } } });
  vi.mocked(service.subscribe).mockReset().mockReturnValue(() => undefined);
  policies = [policy, secondPolicy];
  hasSnapshot = new Set();
  history = [firstSegment, nextSegment, importedEntry];
  balance = { ...annualBalance };
  failure = undefined;
  pageMode = false;
});

describe("HR leave policies and entitlements", () => {
  it("creates a policy, edits its defaults, and preserves an existing entitlement snapshot", async () => {
    hasSnapshot.add(firstEmployee.id);
    const user = renderAt("/hr/policies");
    await firstTable("سياسات الإجازات");
    await user.click(screen.getByRole("button", { name: "إضافة سياسة إجازات" }));
    let dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("اسم السياسة"), { target: { value: "سياسة موارد بشرية اصطناعية" } });
    fireEvent.change(within(dialog).getByLabelText("أيام الاستحقاق السنوي"), { target: { value: "25.5" } });
    await user.click(within(dialog).getByRole("button", { name: "حفظ السياسة" }));
    expect(await screen.findByText("تم حفظ سياسة الإجازات.")).toBeInTheDocument();
    expect(payload(requests("leave_policy_save")[0]?.[1])).toEqual({
      p_policy_id: null, p_name: "سياسة موارد بشرية اصطناعية", p_annual_days: 25.5, p_is_active: true,
    });
    const row = screen.getByRole("row", { name: /سياسة تجريبية ٣٠/u });
    await user.click(within(row).getByRole("button", { name: "تعديل السياسة" }));
    dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("تظل الاستحقاقات السنوية");
    const days = within(dialog).getByLabelText("أيام الاستحقاق السنوي");
    await user.clear(days);
    await user.type(days, "42");
    await user.click(within(dialog).getByRole("button", { name: "حفظ السياسة" }));
    expect(await screen.findByText("٤٢")).toBeInTheDocument();
    expect(requests("leave_update_year")).toHaveLength(0);
    await user.click(screen.getByRole("link", { name: "إدارة الإجازات" }));
    const balances = await firstTable("أرصدة الإجازات السنوية");
    expect(within(balances).getByText("٣٠")).toBeInTheDocument();
  }, 12_000);

  it("requires explicit confirmation for deactivation and translates duplicate policy names", async () => {
    const user = renderAt("/hr/policies");
    const table = await firstTable("سياسات الإجازات");
    await user.click(within(table).getAllByRole("button", { name: "تعديل السياسة" })[0]!);
    const dialog = within(screen.getByRole("dialog"));
    await choose(user, "حالة السياسة", "غير نشطة", screen.getByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "حفظ السياسة" }));
    expect(requests("leave_policy_save")).toHaveLength(0);
    failure = { endpoint: "leave_policy_save", code: "23505", status: 409 };
    await user.click(dialog.getByRole("button", { name: "تأكيد تعطيل السياسة" }));
    expect(await dialog.findByText("اسم السياسة مستخدم بالفعل.")).toBeInTheDocument();
    failure = undefined;
    await user.click(dialog.getByRole("button", { name: "تأكيد تعطيل السياسة" }));
    expect(await within(table).findByText("غير نشطة")).toBeInTheDocument();
    expect(payload(requests("leave_policy_save").at(-1)?.[1]).p_is_active).toBe(false);
  });

  it("assigns a policy for the selected year to a single employee and refetches balances", async () => {
    const user = renderAt(workspace);
    const table = await firstTable("أرصدة الإجازات السنوية");
    const row = within(table).getByRole("row", { name: new RegExp(firstEmployee.full_name, "u") });
    await user.click(within(row).getByText(/.*/u, { selector: "summary" }));
    await user.click(within(row).getByRole("button", { name: "تعيين سياسة إجازات" }));
    const dialog = screen.getByRole("dialog");
    await choose(user, "سياسة الإجازات", "سياسة تجريبية · ٣٠ يوم", dialog);
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    expect(dialog).toHaveTextContent(firstEmployee.full_name);
    expect(requests("leave_assign_policy")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    expect(await within(table).findByText("٣٠")).toBeInTheDocument();
    expect(payload(requests("leave_assign_policy")[0]?.[1])).toEqual({
      p_employee_ids: [firstEmployee.id], p_year: 2026, p_policy_id: policy.id,
    });
    expect(requests("employees").length).toBeGreaterThan(1);
  });

  it("keeps selections across server pages and reports an atomic assignment conflict", async () => {
    pageMode = true;
    const user = renderAt(workspace);
    await firstTable("أرصدة الإجازات السنوية");
    await user.click(screen.getByRole("checkbox", { name: `اختيار ${firstEmployee.full_name}` }));
    await user.click(screen.getByRole("button", { name: "التالي" }));
    await user.click(await screen.findByRole("checkbox", { name: `اختيار ${nextEmployee.full_name}` }));
    expect(screen.getByText("المحددون ٢ من ٥٠٠")).toBeInTheDocument();
    expect(url(requests("employees").at(-1)![0]).searchParams.get("offset")).toBe("20");
    await user.click(screen.getByRole("button", { name: "تعيين للمحددين" }));
    const dialog = screen.getByRole("dialog");
    await choose(user, "سياسة الإجازات", "سياسة تجريبية · ٣٠ يوم", dialog);
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    expect(dialog).toHaveTextContent(firstEmployee.full_name);
    expect(dialog).toHaveTextContent(nextEmployee.full_name);
    hasSnapshot.add(nextEmployee.id);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    expect(await within(dialog).findByText(/لدى أحد الموظفين استحقاق/u)).toBeInTheDocument();
    expect(hasSnapshot.has(firstEmployee.id)).toBe(false);
    expect(requests("leave_assign_policy")).toHaveLength(1);
  });

  it("selects all filtered eligible matches separately from the page and ignores inactive employees", async () => {
    const user = renderAt(workspace + "&q=000&entitlement=missing");
    await firstTable("أرصدة الإجازات السنوية");
    expect(screen.queryByRole("checkbox", { name: `اختيار ${inactiveEmployee.full_name}` })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "اختيار كل المؤهلين المطابقين" }));
    expect(await screen.findByText("المحددون ٢ من ٥٠٠")).toBeInTheDocument();
    const params = url(requests("employees").at(-1)![0]).searchParams;
    expect(params.get("is_active")).toBe("eq.true");
    expect(params.get("snapshot")).toBe("is.null");
    expect(params.get("snapshot.year")).toBe("eq.2026");
    expect(params.get("or")).toContain("employee_code.imatch");
    expect(params.get("limit")).toBe("501");
  });

  it("refuses an over-limit filtered selection instead of silently truncating it", async () => {
    const user = renderAt(workspace);
    await firstTable("أرصدة الإجازات السنوية");
    network.mockResolvedValueOnce(json([nextEmployee], 200, { "Content-Range": "0-0/501" }));
    await user.click(screen.getByRole("button", { name: "اختيار كل المؤهلين المطابقين" }));
    expect(await screen.findByText(/أكثر من ٥٠٠ موظف مطابق/u)).toBeInTheDocument();
    expect(screen.getByText("المحددون ٠ من ٥٠٠")).toBeInTheDocument();
  });

  it("validates carry and settlement, sends both signs, and changes the annual policy only when confirmed", async () => {
    hasSnapshot.add(firstEmployee.id);
    const user = renderAt(workspace);
    const row = within(await firstTable("أرصدة الإجازات السنوية")).getByRole("row", { name: new RegExp(firstEmployee.full_name, "u") });
    await user.click(row.querySelector("summary")!);
    await user.click(within(row).getByRole("button", { name: "تعديل الاستحقاق" }));
    const dialog = within(screen.getByRole("dialog"));
    const settled = dialog.getByLabelText("الأيام المسوّاة");
    await user.clear(settled);
    await user.type(settled, "-1");
    await user.click(dialog.getByRole("button", { name: "حفظ الاستحقاق" }));
    expect(requests("leave_update_year")).toHaveLength(0);
    expect(dialog.getByText(/أدخل قيمة من صفر/u)).toBeInTheDocument();
    await user.clear(settled);
    await user.type(settled, "0");
    await user.click(dialog.getByRole("button", { name: "حفظ الاستحقاق" }));
    await screen.findByText("تم حفظ استحقاق الإجازات.");
    expect(payload(requests("leave_update_year")[0]?.[1])).toEqual({
      p_employee_id: firstEmployee.id, p_year: 2026, p_carried_forward_days: -2.5, p_settled_days: 0,
    });
    await user.click(row.querySelector("summary")!);
    await user.click(within(row).getByRole("button", { name: "تعديل الاستحقاق" }));
    const newDialog = screen.getByRole("dialog");
    const carry = within(newDialog).getByLabelText("الرصيد المرحّل");
    await user.clear(carry);
    await user.type(carry, "4.25");
    await choose(user, "سياسة الإجازات", "سياسة تجريبية ثانية · ٢٦٫٥ يوم", newDialog);
    await user.click(within(newDialog).getByRole("button", { name: "حفظ الاستحقاق" }));
    expect(requests("leave_update_year")).toHaveLength(1);
    await user.click(within(newDialog).getByRole("button", { name: "تأكيد التعيين" }));
    await waitFor(() => expect(requests("leave_update_year")).toHaveLength(2));
    expect(payload(requests("leave_update_year")[1]?.[1])).toMatchObject({ p_carried_forward_days: 4.25, p_new_policy_id: secondPolicy.id });
  });

  it.each([0, -1])("shows an actual %s and distinguishes missing balances, with details for every category", async (remaining) => {
    hasSnapshot.add(firstEmployee.id);
    balance = { ...annualBalance, remaining_days: remaining };
    const user = renderAt(workspace);
    const table = await firstTable("أرصدة الإجازات السنوية");
    const row = within(table).getByRole("row", { name: new RegExp(firstEmployee.full_name, "u") });
    expect(within(row).getByText(remaining === 0 ? "٠" : /-١/u)).toBeInTheDocument();
    expect(within(table).getAllByText("لم يتم تحديد الرصيد")).toHaveLength(2);
    await user.click(row.querySelector("summary")!);
    await user.click(within(row).getByRole("button", { name: "تفاصيل الرصيد" }));
    const dialog = within(screen.getByRole("dialog"));
    for (const label of Object.values(leaveLabels)) expect(dialog.getByText(label)).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "عرض الاستخدام حسب الفترة" }));
    expect(await dialog.findByRole("table", { name: "الاستخدام النشط حسب الفترة" })).toHaveTextContent("سنة ٢٠٢٦");
    expect(requests("leave_usage_by_period")).toHaveLength(1);
  });
});

describe("HR leave records and boundaries", () => {
  it("sends one fractional leave operation for two selected employees and prevents duplicate submissions", async () => {
    const user = renderAt(workspace + "&section=new");
    await user.click(await screen.findByRole("checkbox", { name: new RegExp(firstEmployee.full_name, "u") }, { timeout: 4000 }));
    await user.click(screen.getByRole("checkbox", { name: new RegExp(nextEmployee.full_name, "u") }));
    expect(screen.getByText("المحددون ٢ من ٥٠٠")).toBeInTheDocument();
    expect(screen.queryByText(inactiveEmployee.full_name)).not.toBeInTheDocument();
    await choose(user, "نوع الإجازة", leaveLabels.casual);
    fireEvent.change(screen.getByLabelText("تاريخ البداية"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("تاريخ النهاية"), { target: { value: "2026-12-10" } });
    await user.type(screen.getByLabelText("عدد أيام الإجازة"), "0.5");
    await user.type(screen.getByLabelText("ملاحظات"), "ملاحظة تجريبية");
    const save = screen.getByRole("button", { name: "حفظ الإجازة" });
    let release!: (response: Response) => void;
    network.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    fireEvent.submit(save.closest("form")!);
    fireEvent.submit(save.closest("form")!);
    await waitFor(() => expect(requests("leave_create_records")).toHaveLength(1));
    expect(payload(requests("leave_create_records")[0]?.[1])).toEqual({
      p_employee_ids: [firstEmployee.id, nextEmployee.id], p_leave_type: "casual", p_start_date: "2026-12-10",
      p_end_date: "2026-12-10", p_leave_days: 0.5, p_notes: "ملاحظة تجريبية",
    });
    await act(async () => release(json([{ id: "fixture-created-entry" }])));
    expect(await screen.findByText("تم تسجيل الإجازة وتحديث الأرصدة.")).toBeInTheDocument();
  });

  it("preserves the registration form when HR declines to discard an unsaved draft", async () => {
    const user = renderAt(workspace + "&section=new");
    await user.click(await screen.findByRole("checkbox", { name: new RegExp(firstEmployee.full_name, "u") }, { timeout: 4000 }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      await user.click(screen.getByRole("link", { name: "سجل الإجازات" }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(screen.getByText("المحددون ١ من ٥٠٠")).toBeInTheDocument();
      expect(requests("leave_entries")).toHaveLength(0);
    } finally {
      confirm.mockRestore();
    }
  });

  it("reports overlapping and missing-entitlement failures from the backend without exposing raw details", async () => {
    const user = renderAt(workspace + "&section=new&employee=" + firstEmployee.id);
    expect(await screen.findByText("المحددون ١ من ٥٠٠", {}, { timeout: 4000 })).toBeInTheDocument();
    await choose(user, "نوع الإجازة", leaveLabels.annual);
    fireEvent.change(screen.getByLabelText("تاريخ البداية"), { target: { value: "2026-12-31" } });
    fireEvent.change(screen.getByLabelText("تاريخ النهاية"), { target: { value: "2027-01-01" } });
    await user.type(screen.getByLabelText("عدد أيام الإجازة"), "2");
    failure = { endpoint: "leave_create_records", code: "23503", status: 409 };
    await user.click(screen.getByRole("button", { name: "حفظ الإجازة" }));
    expect(await screen.findByText(/استحقاق الإجازات غير محدد/u)).toBeInTheDocument();
    failure = { endpoint: "leave_create_records", code: "23P01", status: 409 };
    await user.click(screen.getByRole("button", { name: "حفظ الإجازة" }));
    expect(await screen.findByText(/تتداخل الفترة/u)).toBeInTheDocument();
    expect(screen.queryByText("private fixture")).not.toBeInTheDocument();
    expect(requests("leave_create_records")).toHaveLength(2);
  });

  it("reads all active segments across years before one logical group edit", async () => {
    const user = renderAt(workspace + "&section=history");
    const table = await firstTable("سجل الإجازات");
    const row = within(table).getByRole("row", { name: /إجازة اعتيادية/u });
    await user.click(within(row).getByRole("button", { name: "عرض التفاصيل" }));
    const groupTable = await firstTable("أجزاء الإجازة");
    expect(within(groupTable).getAllByRole("row")).toHaveLength(3);
    const params = url(requests("leave_entries").at(-1)![0]).searchParams;
    expect(params.get("manual_group_id")).toBe(`eq.${groupId}`);
    expect(params.get("is_cancelled")).toBe("eq.false");
    expect(params.has("leave_year")).toBe(false);
    await user.click(screen.getByRole("button", { name: "تعديل الإجازة" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("تاريخ البداية")).toHaveValue("2026-12-30");
    expect(within(dialog).getByLabelText("تاريخ النهاية")).toHaveValue("2027-01-02");
    expect(within(dialog).getByLabelText("عدد أيام الإجازة")).toHaveValue(4);
    await user.click(within(dialog).getByRole("button", { name: "حفظ تعديل الإجازة" }));
    expect(await screen.findByText("تم تعديل الإجازة وتحديث الأرصدة.")).toBeInTheDocument();
    expect(requests("leave_edit_record")).toHaveLength(1);
    expect(payload(requests("leave_edit_record")[0]?.[1])).toEqual({
      p_entry_id: firstSegment.id, p_leave_type: "annual", p_start_date: "2026-12-30", p_end_date: "2027-01-02",
      p_leave_days: 4, p_notes: "ملاحظة اختبار",
    });
  });

  it("cancels one group after confirmation and filters cancelled history on the server", async () => {
    const user = renderAt(workspace + "&section=history");
    const table = await firstTable("سجل الإجازات");
    await user.click(within(within(table).getByRole("row", { name: /إجازة اعتيادية/u })).getByRole("button", { name: "عرض التفاصيل" }));
    await user.click(await screen.findByRole("button", { name: "إلغاء الإجازة" }));
    const confirm = screen.getByRole("alertdialog");
    expect(within(confirm).getByRole("button", { name: "رجوع" })).toHaveFocus();
    expect(requests("leave_cancel_record")).toHaveLength(0);
    await user.click(within(confirm).getByRole("button", { name: "تأكيد إلغاء الإجازة" }));
    expect(await screen.findByText("تم إلغاء الإجازة وتحديث الأرصدة.")).toBeInTheDocument();
    await choose(user, "حالة السجل", "ملغاة");
    const cancelled = await firstTable("سجل الإجازات");
    expect(within(cancelled).getByText("ملغاة")).toBeInTheDocument();
    expect(url(requests("leave_entries").at(-1)![0]).searchParams.get("is_cancelled")).toBe("eq.true");
    expect(payload(requests("leave_cancel_record")[0]?.[1])).toEqual({ p_entry_id: firstSegment.id });
    await user.click(within(cancelled).getByRole("button", { name: "عرض التفاصيل" }));
    await firstTable("أجزاء الإجازة");
    expect(screen.queryByRole("button", { name: "تعديل الإجازة" })).not.toBeInTheDocument();
  });

  it("keeps yearly imports read-only and sends server-side filters for source, type, employee and time precision", async () => {
    const user = renderAt(workspace + "&section=history&source=excel&type=sick&period=year&q=000");
    const table = await firstTable("سجل الإجازات");
    expect(within(table).getByText("سنة ٢٠٢٦")).toBeInTheDocument();
    const params = url(requests("leave_entries")[0]![0]).searchParams;
    expect(params.get("source")).toBe("eq.excel");
    expect(params.get("leave_type")).toBe("eq.sick");
    expect(params.get("period_precision")).toBe("eq.year");
    expect(params.get("snapshot.employee.or")).toContain("employee_code.imatch");
    await user.click(within(table).getByRole("button", { name: "عرض التفاصيل" }));
    const imported = await firstTable("الفترة المستوردة");
    expect(imported).toHaveTextContent("سنة ٢٠٢٦");
    expect(imported).not.toHaveTextContent("يناير");
    expect(screen.queryByRole("button", { name: "تعديل الإجازة" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إلغاء الإجازة" })).not.toBeInTheDocument();
  });

  it("preserves history filters and pagination when switching workspace sections", async () => {
    const user = renderAt(workspace + "&section=history&source=excel&historyPage=2");
    await firstTable("سجل الإجازات");
    expect(screen.getByText("صفحة ٢")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "أرصدة الإجازات" }));
    await firstTable("أرصدة الإجازات السنوية");
    await user.click(screen.getByRole("link", { name: "سجل الإجازات" }));
    expect(await screen.findByText("صفحة ٢")).toBeInTheDocument();
    expect(url(requests("leave_entries").at(-1)![0]).searchParams.get("offset")).toBe("20");
    expect(url(requests("leave_entries").at(-1)![0]).searchParams.get("source")).toBe("eq.excel");
  });

  it("reuses the assignment form and scopes history navigation from employee details", async () => {
    const user = renderAt(`/hr/employees/${firstEmployee.id}?year=2026`);
    const assign = await screen.findByRole("button", { name: "تعيين سياسة إجازات" }, { timeout: 4000 });
    expect(screen.getByRole("link", { name: "عرض سجل الإجازات" })).toHaveAttribute("href", `/hr/leave?employee=${firstEmployee.id}&year=2026&section=history`);
    await user.click(assign);
    const dialog = await screen.findByRole("dialog", { name: "تعيين سياسة إجازات" }, { timeout: 4000 });
    await choose(user, "سياسة الإجازات", "سياسة تجريبية · ٣٠ يوم", dialog);
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    expect(await screen.findByText("تم حفظ استحقاق الإجازات.")).toBeInTheDocument();
    expect(requests("employee_dashboard_summary")).toHaveLength(2);
  });

  it("allows read retry after a network error", async () => {
    network.mockRejectedValueOnce(new TypeError("fixture network failure"));
    const user = renderAt(workspace + "&section=history");
    await user.click(await screen.findByRole("button", { name: "إعادة المحاولة" }, { timeout: 4000 }));
    expect(await firstTable("سجل الإجازات")).toBeInTheDocument();
    expect(requests("leave_entries")).toHaveLength(2);
  });

  it.each(["/hr/leave", "/hr/policies"])("denies a verified employee access to %s", async (path) => {
    vi.mocked(service.verify).mockResolvedValue({ ok: true, value: {
      status: "authorized", profile: { role: "employee", employeeId: firstEmployee.id, userId: identity.userId },
    } });
    renderAt(path);
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });

  it("rejects duplicate IDs locally and leaves inactive validation to the atomic RPC", async () => {
    const args = { p_year: 2026, p_policy_id: policy.id, p_employee_ids: [firstEmployee.id, firstEmployee.id] };
    await expect(performLeaveCommand({ name: "leave_assign_policy", args })).rejects.toMatchObject({ code: "22023" });
    expect(network).not.toHaveBeenCalled();
    await expect(performLeaveCommand({
      name: "leave_assign_policy", args: { ...args, p_employee_ids: [firstEmployee.id, inactiveEmployee.id] },
    })).rejects.toMatchObject({ code: "22023" });
    expect(hasSnapshot.size).toBe(0);
  });

  it("validates Gregorian dates, cross-month and cross-year rules, and decimal boundaries", () => {
    expect(calendarSpan("2024-02-28", "2024-03-01")).toBe(3);
    expect(calendarSpan("2026-02-29", "2026-03-01")).toBeNull();
    expect(calendarSpan("2026-12-03", "2026-12-02")).toBeNull();
    const draft = { type: "work_injury", start: "2026-12-31", end: "2027-01-02", days: "3", notes: "" };
    expect(validateLeaveEntry(draft)).toEqual({ type: undefined, dates: undefined, days: undefined, notes: undefined, value: 3 });
    expect(validateLeaveEntry({ ...draft, days: "2.5" }).days).toContain("لكل شهر");
    expect(validateLeaveEntry({ ...draft, start: "2025-12-29", days: "366" }).dates).toContain("٣٦٦");
    expect(decimalDays("-.25", -balanceAdjustmentLimit, balanceAdjustmentLimit)).toBe(-0.25);
    expect(decimalDays("0", 0, balanceAdjustmentLimit)).toBe(0);
    expect(decimalDays("-0.01", 0, balanceAdjustmentLimit)).toBeNull();
    expect(decimalDays("2.001", 0.01, 366)).toBeNull();
    expect(decimalDays("4", 0.01, 3)).toBeNull();
    expect(validEmployeeIds(["invalid"])).toBe(false);
    expect(leaveError(new DataRequestError("unexpected", "import_conflict"), "leave_create_records")).toContain("إجمالي مستورد");
  });
});
