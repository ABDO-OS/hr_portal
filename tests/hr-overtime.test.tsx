import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";
import { validEmployeeIds } from "@/features/employees/validation";
import { performOvertimeCommand } from "@/features/overtime/api/overtime-api";
import { maxHourlyRate, validateOvertimeRecord } from "@/features/overtime/validation";
import { decimalValue } from "@/shared/lib/input-validation";
import type { Database } from "@/shared/types/database";
import { dashboard } from "./fixtures/employee-data";
import { cancelled, first, inactivePolicy, manual, missing, monthTotals, paidPolicy, second, stopped, unknown, yearTotals, zeroPolicy } from "./fixtures/hr-overtime";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://phase06-fixture.example.test", "sb_publishable_phase06_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "phase-06-fixture" },
    global: { fetch: network },
  }) };
});
vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));

const identity = { userId: "fixture-overtime-hr", accessToken: "fixture-overtime-access" };
const service = vi.mocked(authApi!);
const workspace = "/hr/overtime?year=2026&month=12";
const policyPath = "/hr/policies?section=overtime";
type Person = Omit<typeof first, "policy" | "overtime_policy_id"> & { policy: typeof zeroPolicy | null; overtime_policy_id: string | null };
type RecordFixture = typeof manual | typeof unknown;
let policies: (typeof paidPolicy)[];
let people: Person[];
let records: RecordFixture[];
let failure: { endpoint: string; code: string; status: number } | undefined;
let pageChoices: boolean;
let emptyTotals: boolean;
let sessionListener: Parameters<AuthService["subscribe"]>[0];

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function url(input: Parameters<typeof fetch>[0]) {
  return new URL(input instanceof Request ? input.url : input);
}
const requests = (name: string) => network.mock.calls.filter(([input]) => url(input).pathname.endsWith("/" + name));
const payload = (init?: RequestInit) => JSON.parse(String(init?.body));

async function fixture(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const { pathname, searchParams: params } = url(input);
  const endpoint = pathname.split("/").at(-1);
  if (failure?.endpoint === endpoint && failure) return json({ code: failure.code, message: "private fixture" }, failure.status);
  switch (endpoint) {
    case "overtime_policies": return json(policies);
    case "leave_policies": return json([]);
    case "employee_dashboard_summary": {
      const person = people.find((row) => row.id === payload(init).p_employee_id);
      return json(person ? [{ ...dashboard, ...person, employee_id: person.id,
        has_active_overtime_policy: person.policy?.is_active ?? false,
        current_hourly_rate: person.policy?.is_active ? person.policy.hourly_rate : null }] : []);
    }
    case "employees": {
      const ids = params.get("id");
      if (ids?.startsWith("in.(")) {
        const requested = ids.slice(4, -1).split(",");
        return json(people.filter((person) => requested.includes(person.id)));
      }
      if (ids?.startsWith("eq.")) return json(people.filter((person) => person.id === ids.slice(3)));
      if (params.get("is_active") === "eq.true") {
        if (pageChoices && params.get("offset") === "20") return json([second]);
        if (pageChoices) return json([first, ...Array.from({ length: 20 }, (_, index) => ({
          ...first, id: `70000000-0000-4000-8000-${String(300 + index).padStart(12, "0")}`,
          full_name: `موظف اختبار ${index}`, employee_code: `TEST-${index}`,
        }))]);
        return json(people.filter((row) => row.is_active));
      }
      return json(people.filter(({ policy }) => {
        if (params.get("active_policy") === "is.null") return !policy?.is_active;
        if (params.get("active_policy") === "not.is.null") return policy?.is_active;
        return true;
      }));
    }
    case "overtime_entries": return json(records.filter((row) =>
      (!params.has("source") || params.get("source") === `eq.${row.source}`)
      && (!params.has("is_cancelled") || params.get("is_cancelled") === `eq.${row.is_cancelled}`)
      && (!params.has("applied_hourly_rate") || row.applied_hourly_rate === null)));
    case "overtime_entry_amounts": return json(records.filter((row) => !row.is_cancelled)
      .map((row) => ({ id: row.id, overtime_amount: row.applied_hourly_rate === null ? null : row.hours * row.applied_hourly_rate })));
    case "overtime_monthly_summary": return json(emptyTotals ? [] : [monthTotals]);
    case "overtime_yearly_summary": return json(emptyTotals ? [] : [yearTotals]);
    case "overtime_policy_save": {
      const body = payload(init);
      const row = { id: body.p_policy_id ?? "70000000-0000-4000-8000-000000000010", name: body.p_name,
        hourly_rate: body.p_hourly_rate, is_active: body.p_is_active };
      policies = [...policies.filter((policy) => policy.id !== row.id), row];
      return json(row);
    }
    case "overtime_assign_policy": {
      const body = payload(init);
      const policy = policies.find(({ id }) => id === body.p_policy_id);
      if ((body.p_policy_id !== null && !policy?.is_active) ||
          body.p_employee_ids.some((id: string) => !people.find((person) => person.id === id)?.is_active)) {
        return json({ code: "22023", message: "private fixture" }, 400);
      }
      people = people.map((row) => body.p_employee_ids.includes(row.id)
        ? { ...row, overtime_policy_id: policy?.id ?? null, policy: policy ?? null } : row);
      return json([{ id: first.id }]);
    }
    case "overtime_create_records": return json([{ id: manual.id }]);
    case "overtime_edit_record": {
      const body = payload(init);
      const previous = records.find(({ id }) => id === body.p_entry_id);
      if (!previous) return json({ code: "P0002" }, 404);
      const next = { ...previous, id: "70000000-0000-4000-8000-000000000210", work_date: body.p_work_date,
        hours: body.p_hours, notes: body.p_notes ?? null };
      records = [...records.map((row) => row.id === previous.id ? { ...row, is_cancelled: true } : row), next];
      return json(next);
    }
    case "overtime_cancel_record":
      records = records.map((row) => row.id === payload(init).p_entry_id ? { ...row, is_cancelled: true } : row);
      return json(1);
    default: throw new Error("Unexpected fixture endpoint");
  }
}

function renderAt(path: string) {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return userEvent.setup();
}
function table(name: string) { return screen.findByRole("table", { name }); }
async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string | RegExp, area: HTMLElement = document.body) {
  const select = await within(area).findByRole("combobox", { name: label });
  select.focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: option }));
}
function recordInput(hours = "2.75") {
  fireEvent.change(screen.getByLabelText("تاريخ العمل"), { target: { value: "2026-12-19" } });
  fireEvent.change(screen.getByLabelText("عدد ساعات العمل الإضافي"), { target: { value: hours } });
}

beforeAll(async () => {
  // Warm the Vite module graph outside interaction assertions. The routes still render through Suspense.
  await Promise.all([
    import("@/app/pages/HRPoliciesPage"),
    import("@/features/overtime/components/OvertimePoliciesSection"),
    import("@/features/overtime/pages/HROvertimePage"),
    import("@/features/employees/pages/EmployeeDetailsPage"),
  ]);
});

beforeEach(() => {
  network.mockReset().mockImplementation(fixture);
  service.restore.mockReset().mockResolvedValue({ ok: true, value: identity });
  service.verify.mockReset().mockResolvedValue({ ok: true, value: { status: "authorized", profile: { role: "hr", userId: identity.userId } } });
  service.subscribe.mockReset().mockImplementation((listener) => { sessionListener = listener; return () => undefined; });
  policies = [zeroPolicy, paidPolicy, inactivePolicy];
  people = [first, second, missing, stopped];
  records = [manual, unknown, cancelled];
  failure = undefined;
  pageChoices = false;
  emptyTotals = false;
});

describe("HR overtime policies and assignments", () => {
  it("creates a zero-rate policy and edits a rate without changing recorded work", async () => {
    const user = renderAt(policyPath);
    const policiesTable = await table("سياسات العمل الإضافي");
    expect(within(policiesTable).getByText("٠")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "إضافة سياسة عمل إضافي" }));
    let dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("اسم السياسة"), { target: { value: "سياسة اختبار الصفر" } });
    fireEvent.change(within(dialog).getByLabelText("سعر الساعة"), { target: { value: "0" } });
    await user.click(within(dialog).getByRole("button", { name: "حفظ السياسة" }));
    await screen.findByText("تم حفظ سياسة العمل الإضافي.");
    expect(payload(requests("overtime_policy_save")[0]?.[1])).toEqual({
      p_policy_id: null, p_name: "سياسة اختبار الصفر", p_hourly_rate: 0, p_is_active: true,
    });
    const row = screen.getByRole("row", { name: /سياسة ساعات تجريبية/u });
    await user.click(within(row).getByRole("button", { name: "تعديل السياسة" }));
    dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("تحتفظ السجلات السابقة بالسعر المطبق");
    fireEvent.change(within(dialog).getByLabelText("سعر الساعة"), { target: { value: "45.25" } });
    await user.click(within(dialog).getByRole("button", { name: "حفظ السياسة" }));
    expect(await screen.findByText("٤٥٫٢٥")).toBeInTheDocument();
    expect(requests("overtime_edit_record")).toHaveLength(0);
    expect(records[0]?.applied_hourly_rate).toBe(35);
  });

  it("requires confirmation before deactivating and translates duplicate policy names", async () => {
    const user = renderAt(policyPath);
    const policiesTable = await table("سياسات العمل الإضافي");
    await user.click(within(within(policiesTable).getByRole("row", { name: /سياسة ساعات تجريبية/u })).getByRole("button", { name: "تعديل السياسة" }));
    const dialog = screen.getByRole("dialog");
    await choose(user, "حالة السياسة", "غير نشطة", dialog);
    await user.click(within(dialog).getByRole("button", { name: "حفظ السياسة" }));
    expect(requests("overtime_policy_save")).toHaveLength(0);
    failure = { endpoint: "overtime_policy_save", code: "23505", status: 409 };
    await user.click(within(dialog).getByRole("button", { name: "تأكيد تعطيل السياسة" }));
    expect(await within(dialog).findByText("اسم السياسة مستخدم بالفعل.")).toBeInTheDocument();
    failure = undefined;
    await user.click(within(dialog).getByRole("button", { name: "تأكيد تعطيل السياسة" }));
    await screen.findByText("تم حفظ سياسة العمل الإضافي.");
    expect(payload(requests("overtime_policy_save").at(-1)?.[1]).p_is_active).toBe(false);
  });

  it("shows zero, missing and inactive assignments and filters on the server", async () => {
    const user = renderAt(workspace + "&section=assignments&assignmentQ=000");
    const rows = await table("تعيين أسعار الساعات");
    expect(within(rows).getByText("٠")).toBeInTheDocument();
    expect(within(rows).getByText("سياسة غير نشطة")).toBeInTheDocument();
    expect(within(rows).getByText("بلا سياسة نشطة")).toBeInTheDocument();
    await choose(user, "حالة التعيين", "بلا سياسة نشطة");
    expect(within(await table("تعيين أسعار الساعات")).queryByText("٠")).not.toBeInTheDocument();
    const params = url(requests("employees").at(-1)![0]).searchParams;
    expect(params.get("active_policy")).toBe("is.null");
    expect(params.get("active_policy.is_active")).toBe("eq.true");
    expect(params.get("or")).toContain("employee_code.imatch");
    expect(params.get("limit")).toBe("21");
  });

  it("explicitly clears an individual assignment and reloads the roster", async () => {
    const user = renderAt(workspace + "&section=assignments");
    const rows = await table("تعيين أسعار الساعات");
    const row = within(rows).getByRole("row", { name: new RegExp(second.full_name, "u") });
    await user.click(row.querySelector("summary")!);
    await user.click(within(row).getByRole("button", { name: "تغيير التعيين" }));
    const dialog = screen.getByRole("dialog");
    await choose(user, "سياسة العمل الإضافي", "إزالة التعيين الحالي", dialog);
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    expect(dialog).toHaveTextContent("سيُزال التعيين الحالي");
    expect(requests("overtime_assign_policy")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد إزالة التعيين" }));
    await screen.findByText("تم تحديث تعيين سياسة العمل الإضافي.");
    expect(payload(requests("overtime_assign_policy")[0]?.[1])).toEqual({ p_employee_ids: [second.id], p_policy_id: null });
    expect(requests("employees")).toHaveLength(2);
  });

  it("keeps selections across pages, ignores inactive policies, and reports an atomic assignment failure", async () => {
    pageChoices = true;
    const user = renderAt(workspace + "&section=assignments");
    await table("تعيين أسعار الساعات");
    await user.click(screen.getByRole("button", { name: "تعيين لمجموعة موظفين" }));
    const dialog = screen.getByRole("dialog");
    await user.click(await within(dialog).findByRole("checkbox", { name: /000P01/u }));
    await user.click(within(dialog).getByRole("button", { name: "التالي" }));
    await user.click(await within(dialog).findByRole("checkbox", { name: /000P02/u }));
    expect(within(dialog).getByText("المحددون ٢ من ٥٠٠")).toBeInTheDocument();
    const picker = within(dialog).getByRole("combobox", { name: "سياسة العمل الإضافي" });
    picker.focus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("option", { name: /سياسة موقوفة تجريبية/u })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /سياسة ساعات تجريبية/u }));
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    expect(dialog).toHaveTextContent(first.full_name);
    expect(dialog).toHaveTextContent(second.full_name);
    expect(dialog).toHaveTextContent("٢٧٫٥");
    people = people.map((row) => row.id === second.id ? { ...row, is_active: false } : row);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    expect(await within(dialog).findByText(/تحقق من نشاط الموظفين/u)).toBeInTheDocument();
    expect(people[0]?.overtime_policy_id).toBe(zeroPolicy.id);
    expect(requests("overtime_assign_policy")).toHaveLength(1);
    people = people.map((row) => row.id === second.id ? { ...row, is_active: true } : row);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    await screen.findByText("تم تحديث تعيين سياسة العمل الإضافي.");
    expect(payload(requests("overtime_assign_policy").at(-1)?.[1])).toEqual({
      p_employee_ids: [first.id, second.id], p_policy_id: paidPolicy.id,
    });
    expect(people[0]?.overtime_policy_id).toBe(paidPolicy.id);
  });
});

describe("HR overtime records and reporting", () => {
  it("reviews distinct rates and submits one fractional batch without rate or amount overrides", async () => {
    const user = renderAt(workspace + "&section=new");
    await user.click(await screen.findByRole("checkbox", { name: /000P01/u }));
    await user.click(screen.getByRole("checkbox", { name: /000P02/u }));
    expect(screen.queryByRole("checkbox", { name: /000P04/u })).not.toBeInTheDocument();
    recordInput();
    fireEvent.change(screen.getByLabelText("ملاحظات"), { target: { value: "ملاحظة اختبار" } });
    await user.click(screen.getByRole("button", { name: "مراجعة التسجيل" }));
    expect(await screen.findByText("سياسة صفرية تجريبية · ٠")).toBeInTheDocument();
    expect(screen.getByText("سياسة ساعات تجريبية · ٢٧٫٥")).toBeInTheDocument();
    expect(screen.getByText(/٢ موظف ·.*٢٫٧٥ ساعة لكل موظف/u)).toBeInTheDocument();
    expect(requests("overtime_create_records")).toHaveLength(0);
    const confirm = screen.getByRole("button", { name: "تأكيد التسجيل" });
    let finish!: (response: Response) => void;
    network.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.submit(confirm.closest("form")!);
    fireEvent.submit(confirm.closest("form")!);
    await waitFor(() => expect(requests("overtime_create_records")).toHaveLength(1));
    expect(payload(requests("overtime_create_records")[0]?.[1])).toEqual({
      p_employee_ids: [first.id, second.id], p_work_date: "2026-12-19", p_hours: 2.75, p_notes: "ملاحظة اختبار",
    });
    await act(async () => finish(json([{ id: manual.id }])));
    expect(await screen.findByText("تم تسجيل العمل الإضافي وتحديث الملخصات.")).toBeInTheDocument();
  });

  it("identifies someone without a policy in the review and prevents sending the batch", async () => {
    const user = renderAt(workspace + "&section=new");
    await user.click(await screen.findByRole("checkbox", { name: /000P03/u }));
    recordInput();
    await user.click(screen.getByRole("button", { name: "مراجعة التسجيل" }));
    expect(await screen.findByText("بلا سياسة نشطة")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تأكيد التسجيل" })).toBeDisabled();
    expect(requests("overtime_create_records")).toHaveLength(0);
  });

  it("supports individual creation and reports a duplicate manual or imported date", async () => {
    const user = renderAt(workspace + "&section=new&employee=" + first.id);
    await screen.findByText("المحددون ١ من ٥٠٠");
    recordInput("1.25");
    await user.click(screen.getByRole("button", { name: "مراجعة التسجيل" }));
    await screen.findByText("سياسة صفرية تجريبية · ٠");
    failure = { endpoint: "overtime_create_records", code: "23505", status: 409 };
    await user.click(screen.getByRole("button", { name: "تأكيد التسجيل" }));
    expect(await screen.findByText(/يوجد سجل نشط يدوي أو مستورد/u)).toBeInTheDocument();
    expect(screen.queryByText("private fixture")).not.toBeInTheDocument();
    failure = undefined;
    await user.click(screen.getByRole("button", { name: "تأكيد التسجيل" }));
    await screen.findByText("تم تسجيل العمل الإضافي وتحديث الملخصات.");
    expect(payload(requests("overtime_create_records").at(-1)?.[1])).toEqual({
      p_employee_ids: [first.id], p_work_date: "2026-12-19", p_hours: 1.25,
    });
  });

  it("allows explicit read retry after a network failure during review", async () => {
    const user = renderAt(workspace + "&section=new");
    await user.click(await screen.findByRole("checkbox", { name: /000P01/u }));
    recordInput();
    network.mockRejectedValueOnce(new TypeError("synthetic transport failure"));
    await user.click(screen.getByRole("button", { name: "مراجعة التسجيل" }));
    const retry = await screen.findByRole("button", { name: "إعادة المحاولة" });
    expect(screen.getByRole("button", { name: "تأكيد التسجيل" })).toBeDisabled();
    expect(requests("overtime_create_records")).toHaveLength(0);
    await user.click(retry);
    expect(await screen.findByText("سياسة صفرية تجريبية · ٠")).toBeInTheDocument();
  });

  it("preserves the applied historical rate when editing and uses only the named edit arguments", async () => {
    const user = renderAt(workspace);
    const history = await table("سجل العمل الإضافي");
    const row = within(history).getByRole("row", { name: /١٨ ديسمبر/u });
    await user.click(within(row).getByRole("button", { name: "عرض التفاصيل" }));
    await user.click(screen.getByRole("button", { name: "تعديل السجل" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("سعر الساعة الأصلي ٣٥");
    fireEvent.change(within(dialog).getByLabelText("عدد ساعات العمل الإضافي"), { target: { value: "3.5" } });
    await user.click(within(dialog).getByRole("button", { name: "حفظ التعديل" }));
    expect(await screen.findByText("تم تعديل السجل وتحديث الملخصات.")).toBeInTheDocument();
    expect(payload(requests("overtime_edit_record")[0]?.[1])).toEqual({
      p_entry_id: manual.id, p_work_date: manual.work_date, p_hours: 3.5, p_notes: manual.notes,
    });
    expect(within(history).getByText("١٢٢٫٥")).toBeInTheDocument();
    expect(records.find(({ hours }) => hours === 3.5)?.applied_hourly_rate).toBe(35);
    expect(requests("overtime_entries")).toHaveLength(2);
    expect(requests("overtime_entry_amounts")).toHaveLength(2);
  });

  it("confirms manual cancellation and keeps cancelled history outside the amounts request", async () => {
    const user = renderAt(workspace);
    const history = await table("سجل العمل الإضافي");
    await user.click(within(within(history).getByRole("row", { name: /١٨ ديسمبر/u })).getByRole("button", { name: "عرض التفاصيل" }));
    await user.click(screen.getByRole("button", { name: "إلغاء السجل" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("سيُستبعد");
    expect(requests("overtime_cancel_record")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد إلغاء السجل" }));
    await screen.findByText("تم إلغاء السجل وتحديث الملخصات.");
    expect(payload(requests("overtime_cancel_record")[0]?.[1])).toEqual({ p_entry_id: manual.id });
    expect(within(history).getAllByText("خارج الإجماليات")).toHaveLength(2);
    expect(url(requests("overtime_entry_amounts").at(-1)![0]).searchParams.get("id")).not.toContain(manual.id);
  });

  it("displays missing historical prices on read-only imports and preserves server filters across sections", async () => {
    const user = renderAt(workspace + "&source=excel&missingRate=yes&historyQ=000&historyPage=2");
    let rows = await table("سجل العمل الإضافي");
    expect(within(rows).getByText("سعر غير معروف")).toBeInTheDocument();
    expect(within(rows).getByText("غير محسوب")).toBeInTheDocument();
    const query = url(requests("overtime_entries")[0]![0]).searchParams;
    expect(query.get("employee.or")).toContain("employee_code.imatch");
    expect(query.get("offset")).toBe("20");
    expect(query.get("applied_hourly_rate")).toBe("is.null");
    expect(query.get("source")).toBe("eq.excel");
    await user.click(within(rows).getByRole("button", { name: "عرض التفاصيل" }));
    expect(screen.queryByRole("button", { name: "تعديل السجل" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إلغاء السجل" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "عرض ملخص الموظف" }));
    await screen.findByRole("region", { name: "ملخص سنة ٢٠٢٦" });
    await user.click(screen.getByRole("link", { name: "سجل العمل الإضافي" }));
    rows = await table("سجل العمل الإضافي");
    expect(within(rows).getByText("مستورد")).toBeInTheDocument();
    expect(screen.getByText("صفحة ٢")).toBeInTheDocument();
  });

  it.each([false, true])("uses monthly and annual server summaries (empty=%s)", async (empty) => {
    emptyTotals = empty;
    renderAt(workspace + "&section=summary&employee=" + first.id);
    const month = within(await screen.findByRole("region", { name: "ديسمبر ٢٠٢٦" }));
    const year = within(screen.getByRole("region", { name: "ملخص سنة ٢٠٢٦" }));
    expect(url(requests("overtime_monthly_summary")[0]![0]).searchParams.get("reporting_month")).toBe("eq.2026-12-01");
    expect(url(requests("overtime_yearly_summary")[0]![0]).searchParams.get("employee_id")).toBe(`eq.${first.id}`);
    if (empty) {
      expect(month.getAllByText("٠")).toHaveLength(5);
      expect(year.getAllByText("٠")).toHaveLength(5);
    } else {
      expect(month.getByText("٧٠")).toBeInTheDocument();
      expect(month.getByText("١٫٢٥")).toBeInTheDocument();
      expect(year.getByText("١٤٠")).toBeInTheDocument();
      expect(year.getByText("غير مكتمل")).toBeInTheDocument();
    }
    expect(requests("overtime_entries")).toHaveLength(0);
  });

  it("reuses the assignment form from employee details and refreshes the dashboard response", async () => {
    const user = renderAt(`/hr/employees/${first.id}?year=2026&month=12`);
    await user.click(await screen.findByRole("button", { name: "تعيين سياسة العمل الإضافي" }));
    const dialog = await screen.findByRole("dialog", { name: "تعيين سياسة العمل الإضافي" });
    await choose(user, "سياسة العمل الإضافي", /سياسة ساعات تجريبية/u, dialog);
    await user.click(within(dialog).getByRole("button", { name: "مراجعة التعيين" }));
    await user.click(within(dialog).getByRole("button", { name: "تأكيد التعيين" }));
    await screen.findByText("تم تحديث تعيين سياسة العمل الإضافي.");
    expect(requests("employee_dashboard_summary")).toHaveLength(2);
    expect(within(screen.getByRole("region", { name: "العمل الإضافي" })).getByText("٢٧٫٥")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "تغيير سعر الساعة" })).toHaveAttribute("href",
      `/hr/overtime?employee=${first.id}&year=2026&month=12&section=assignments`);
  });

  it("denies a verified employee access to the HR workspace", async () => {
    service.verify.mockResolvedValue({ ok: true, value: { status: "authorized", profile: {
      role: "employee", employeeId: first.id, userId: identity.userId,
    } } });
    renderAt(workspace);
    await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" });
    expect(network).not.toHaveBeenCalled();
  });

  it("removes HR data when the session expires", async () => {
    renderAt(workspace);
    await table("سجل العمل الإضافي");
    act(() => sessionListener(null, false));
    expect(await screen.findByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
    expect(screen.queryByText(first.full_name)).not.toBeInTheDocument();
  });
});

describe("overtime validation boundaries", () => {
  it("validates fractional hours, Gregorian dates, notes, and the hourly rate maximum", () => {
    expect(validateOvertimeRecord("2028-02-29", "23.75", "").hours).toBe(23.75);
    expect(validateOvertimeRecord("2026-02-29", "24", "").dateError).toBeTruthy();
    expect(validateOvertimeRecord("2026-12-19", "0", "").hoursError).toBeTruthy();
    expect(validateOvertimeRecord("2026-12-19", "24.01", "").hoursError).toBeTruthy();
    expect(validateOvertimeRecord("2026-12-19", "1.111", "x".repeat(2001)).notesError).toBeTruthy();
    expect(decimalValue("0", 0, maxHourlyRate)).toBe(0);
    expect(decimalValue("9999999999.99", 0, maxHourlyRate)).toBe(maxHourlyRate);
    expect(decimalValue("10000000000", 0, maxHourlyRate)).toBeNull();
    expect(decimalValue("0.001", 0, maxHourlyRate)).toBeNull();
  });

  it("rejects duplicate identifiers before sending the RPC and recognizes the batch limit", async () => {
    await expect(performOvertimeCommand({ name: "overtime_assign_policy", args: {
      p_employee_ids: [first.id, first.id], p_policy_id: paidPolicy.id,
    } })).rejects.toMatchObject({ code: "22023" });
    expect(network).not.toHaveBeenCalled();
    const ids = Array.from({ length: 501 }, (_, index) => `70000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
    expect(validEmployeeIds(ids.slice(0, 500))).toBe(true);
    expect(validEmployeeIds(ids)).toBe(false);
  });
});
