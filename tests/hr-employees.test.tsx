import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";
import { updateEmployee } from "@/features/employees/api/employees-api";
import { accountFailure } from "@/features/employees/account-feedback";
import { AccountRequestError } from "@/features/employees/api/account-api";
import { validateEmployee, validatePassword } from "@/features/employees/validation";
import type { Database } from "@/shared/types/database";
import { dashboard, employeeName } from "./fixtures/employee-data";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://hr-fixture.example.test", "sb_publishable_hr_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "phase-04-fixture" },
    global: { fetch: network },
  }) };
});
vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));

const service = vi.mocked(authApi!);
const identity = { userId: "hr-fixture-a", accessToken: "hr-fixture-access-a" };
const nextIdentity = { userId: "hr-fixture-b", accessToken: "hr-fixture-access-b" };
const id = "00000000-0000-4000-8000-000000000001";
const code = "000A17";
const directory = "/hr/employees";
const details = `${directory}/${id}`;
const password = "fixture-password-04";
const linkedRow = { id, employee_code: code, full_name: employeeName, job_title: "فنية", is_active: true, account: { is_active: true } };
let row: Omit<typeof linkedRow, "account" | "job_title"> & { account: typeof linkedRow.account | null; job_title: string | null };
let emit: Parameters<AuthService["subscribe"]>[0];

function json(body: object, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function url(input: Parameters<typeof fetch>[0]) {
  return new URL(input instanceof Request ? input.url : input);
}
const requests = (name: string, method?: string) => network.mock.calls.filter(([input, init]) =>
  url(input).pathname.endsWith("/" + name) && (!method || init?.method === method));
const payload = (init?: RequestInit) => JSON.parse(String(init?.body));
const lastParams = () => url(requests("employees", "GET").at(-1)![0]).searchParams;

async function fixture(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const { pathname } = url(input);
  if (pathname.endsWith("/employee_dashboard_summary")) {
    const args = payload(init);
    return json([{
      ...dashboard, employee_id: args.p_employee_id, employee_code: row.employee_code, full_name: row.full_name,
      job_title: row.job_title, is_active: row.is_active, has_employee_profile: Boolean(row.account),
      employee_profile_is_active: row.account?.is_active ?? null, has_leave_entitlement: false,
      current_hourly_rate: null, has_active_overtime_policy: false, remaining_days: null,
      reporting_year: args.p_year, reporting_month: args.p_month,
    }]);
  }
  if (pathname.endsWith("/employees")) {
    if (init?.method === "POST") return json({ id, ...payload(init) }, 201);
    if (init?.method === "PATCH") {
      row = { ...row, ...payload(init) };
      return json([row]);
    }
    return json([row]);
  }
  if (pathname.endsWith("/employee-account-admin")) {
    const change = payload(init);
    if (change.action === "create") row = { ...row, account: { is_active: true } };
    if (change.action === "set_active") {
      row = { ...row, is_active: change.is_active, account: row.account && { is_active: change.is_active } };
    }
    return json({ success: true, employee_id: id }, change.action === "create" ? 201 : 200);
  }
  throw new Error("Unexpected fixture endpoint");
}

function renderAt(path: string) {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return userEvent.setup();
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  const combobox = screen.getByRole("combobox", { name: label });
  combobox.focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: option }));
}

async function enterPasswords(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, value: string) {
  await user.type(within(dialog).getByLabelText("كلمة المرور الجديدة"), value);
  await user.type(within(dialog).getByLabelText("تأكيد كلمة المرور"), value);
}

beforeEach(() => {
  row = { ...linkedRow };
  network.mockReset().mockImplementation(fixture);
  Object.values(service).forEach((method) => method.mockReset());
  service.restore.mockResolvedValue({ ok: true, value: identity });
  service.verify.mockImplementation(async (session) => ({
    ok: true, value: { status: "authorized", profile: { role: "hr", userId: session.userId } },
  }));
  service.subscribe.mockImplementation((listener) => { emit = listener; return () => undefined; });
});

describe("HR employee routes with intercepted Supabase requests", () => {
  it("loads a bounded page and keeps profile status separate from employee status", async () => {
    row = { ...row, account: { is_active: false } };
    let finish!: (data: Response) => void;
    network.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    renderAt(directory);
    await waitFor(() => expect(requests("employees")).toHaveLength(1), { timeout: 4000 });
    expect(screen.getByRole("status")).toHaveTextContent("جارٍ تحميل البيانات");
    await act(async () => finish(json([row])));
    const table = await screen.findByRole("table", { name: "دليل الموظفين" });
    expect(within(table).getByText("حساب معطّل")).toBeInTheDocument();
    expect(within(table).getByText("نشط")).toBeInTheDocument();
    expect(lastParams().get("select")).toContain("account:profiles(is_active)");
    expect(lastParams().get("limit")).toBe("21");
    expect(lastParams().get("order")).toBe("full_name.asc,id.asc");
    expect(requests("profiles")).toHaveLength(0);
  });

  it("sends escaped search and both filters to the server, resets the offset, and clears filters", async () => {
    const user = renderAt(directory + "?page=3");
    await screen.findByRole("table");
    expect(lastParams().get("offset")).toBe("40");
    await user.type(screen.getByRole("searchbox"), "00A.(7),*");
    await user.click(screen.getByRole("button", { name: "بحث" }));
    await waitFor(() => {
      expect(lastParams().get("offset")).toBe("0");
      const literal = String.raw`"00A\\.\\(7\\),\\*"`;
      expect(lastParams().get("or")).toBe(`(full_name.imatch.${literal},employee_code.imatch.${literal})`);
    });
    await choose(user, "حالة الموظف", "غير نشط");
    await choose(user, "توفر حساب الدخول", "بلا حساب دخول");
    await waitFor(() => {
      expect(lastParams().get("is_active")).toBe("eq.false");
      expect(lastParams().get("account")).toBe("is.null");
    });
    await choose(user, "توفر حساب الدخول", "لديه حساب دخول");
    await waitFor(() => expect(lastParams().get("account")).toBe("not.is.null"));
    await user.click(screen.getByRole("button", { name: "مسح المرشحات" }));
    await waitFor(() => expect(lastParams().has("or")).toBe(false));
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("sorts and paginates on the server, then restores the directory URL after viewing details", async () => {
    network.mockImplementation((input, init) => url(input).pathname.endsWith("/employees")
      ? Promise.resolve(json(Array.from({ length: lastParams().get("offset") === "0" ? 21 : 1 }, (_, i) => ({
        ...row, id: i === 0 ? id : `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      })))) : fixture(input, init));
    const user = renderAt(directory + "?q=000");
    let table = await screen.findByRole("table");
    await user.click(within(table).getByRole("button", { name: "كود الموظف" }));
    table = await screen.findByRole("table");
    await user.click(within(table).getByRole("button", { name: "كود الموظف" }));
    await waitFor(() => expect(lastParams().get("order")).toBe("employee_code.desc,id.asc"));
    await user.click(await screen.findByRole("button", { name: "التالي" }));
    await user.click(await screen.findByRole("link", { name: employeeName }));
    expect(await screen.findByRole("heading", { name: "تفاصيل الموظف" })).toBeInTheDocument();
    const back = screen.getByRole("link", { name: "العودة إلى الموظفين" });
    expect(back).toHaveAttribute("href", directory + "?q=000&sort=employee_code&dir=desc&page=2");
    await user.click(back);
    expect(await screen.findByText("صفحة ٢")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("000");
  });

  it("renders empty and denied directory responses", async () => {
    network.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json({ code: "42501", message: "private fixture" }, 403));
    const user = renderAt(directory);
    expect(await screen.findByText("لا يوجد موظفون مطابقون.")).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox"), "fixture");
    await user.click(screen.getByRole("button", { name: "بحث" }));
    expect(await screen.findByText("غير مصرح لك بالوصول")).toBeInTheDocument();
    expect(screen.queryByText("private fixture")).not.toBeInTheDocument();
  });

  it("recovers a directory network failure on explicit retry", async () => {
    network.mockRejectedValueOnce(new TypeError("fixture network failure"));
    const user = renderAt(directory);
    await user.click(await screen.findByRole("button", { name: "إعادة المحاولة" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(requests("employees")).toHaveLength(2);
  });

  it("validates creation, reports duplicate codes, and saves leading zeros once without provisioning an account", async () => {
    const user = renderAt(directory);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "إضافة موظف" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "حفظ البيانات" });
    await user.click(save);
    expect(within(dialog).getByText("أدخل كود الموظف.")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("كود الموظف"), "000B03");
    await user.type(within(dialog).getByLabelText("الاسم الكامل"), "موظف جديد تجريبي");
    network.mockResolvedValueOnce(json({ code: "23505", message: "private fixture" }, 409));
    await user.click(save);
    expect(await within(dialog).findByText("كود الموظف مستخدم بالفعل.")).toBeInTheDocument();
    let finish!: (data: Response) => void;
    network.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.submit(save.closest("form")!);
    fireEvent.submit(save.closest("form")!);
    await waitFor(() => expect(requests("employees", "POST")).toHaveLength(2));
    const expected = { employee_code: "000B03", full_name: "موظف جديد تجريبي", job_title: null };
    expect(payload(requests("employees", "POST").at(-1)![1])).toEqual(expected);
    await act(async () => finish(json({ id, ...expected }, 201)));
    expect(await screen.findByText("تمت إضافة الموظف.")).toBeInTheDocument();
    expect(requests("employees", "GET")).toHaveLength(2);
    expect(requests("employee-account-admin")).toHaveLength(0);
  });

  it("protects unsaved edits and updates only the permitted fields", async () => {
    const user = renderAt(details);
    await user.click(await screen.findByRole("button", { name: "تعديل البيانات" }));
    const dialog = await screen.findByRole("dialog");
    const employeeCode = within(dialog).getByLabelText("كود الموظف");
    expect(employeeCode).toHaveAttribute("readonly");
    expect(employeeCode).toHaveValue(code);
    const jobTitle = within(dialog).getByLabelText("المسمى الوظيفي");
    await user.clear(jobTitle);
    await user.type(jobTitle, "مسمى تجريبي جديد");
    await user.keyboard("{Escape}");
    expect(within(dialog).getByText(/تغييرات غير محفوظة/u)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "متابعة التعديل" }));
    await user.click(within(dialog).getByRole("button", { name: "حفظ البيانات" }));
    expect(await screen.findByText("تم تحديث بيانات الموظف.")).toBeInTheDocument();
    expect(screen.getByText("مسمى تجريبي جديد")).toBeInTheDocument();
    expect(payload(requests("employees", "PATCH")[0]![1])).toEqual({ full_name: employeeName, job_title: "مسمى تجريبي جديد" });
    expect(requests("employee_dashboard_summary")).toHaveLength(2);
  });

  it("omits protected keys even from a structurally compatible update object", async () => {
    const input = { full_name: "اسم تجريبي", job_title: null, employee_code: "changed", is_active: false, role: "hr" };
    await updateEmployee(id, input);
    const [target, init] = requests("employees", "PATCH")[0]!;
    expect(url(target).searchParams.get("id")).toBe(`eq.${id}`);
    expect(payload(init)).toEqual({ full_name: input.full_name, job_title: null });
  });

  it("renders missing entitlement and policy and preserves a partial historical overtime total", async () => {
    row.account = null;
    renderAt(details + "?year=2026&month=11");
    expect(await screen.findByText("لم يتم تحديد استحقاق الإجازات لهذه السنة.")).toBeInTheDocument();
    expect(screen.getByText("لا توجد سياسة عمل إضافي نشطة.")).toBeInTheDocument();
    expect(screen.getByText("غير مكتمل")).toBeInTheDocument();
    expect(screen.getByText("ساعات دون سعر محدد")).toBeInTheDocument();
    expect(screen.getByText("بلا حساب دخول")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إنشاء حساب دخول" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إعادة تعيين كلمة المرور" })).not.toBeInTheDocument();
    expect(payload(requests("employee_dashboard_summary")[0]![1])).toEqual({
      p_employee_id: id, p_year: 2026, p_month: "2026-11-01",
    });
  });

  it("validates and masks password inputs, clears them on close, and creates the account once", async () => {
    row.account = null;
    const user = renderAt(details);
    const trigger = await screen.findByRole("button", { name: "إنشاء حساب دخول" });
    await user.click(trigger);
    let dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "إنشاء حساب دخول" }));
    expect(within(dialog).getByText("أدخل ١٢ حرفًا على الأقل.")).toBeInTheDocument();
    await enterPasswords(user, dialog, password);
    await user.click(within(dialog).getByRole("button", { name: "إظهار كلمتي المرور" }));
    expect(within(dialog).getByLabelText("كلمة المرور الجديدة")).toHaveAttribute("type", "text");
    await user.click(within(dialog).getByRole("button", { name: "إلغاء" }));
    await user.click(trigger);
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("كلمة المرور الجديدة")).toHaveValue("");
    await enterPasswords(user, dialog, password);
    const save = within(dialog).getByRole("button", { name: "إنشاء حساب دخول" });
    fireEvent.submit(save.closest("form")!);
    fireEvent.submit(save.closest("form")!);
    expect(await screen.findByText("تم إنشاء حساب الدخول.")).toBeInTheDocument();
    expect(requests("employee-account-admin")).toHaveLength(1);
    expect(payload(requests("employee-account-admin")[0]![1])).toEqual({ action: "create", employee_id: id, password });
    expect(await screen.findByRole("button", { name: "إعادة تعيين كلمة المرور" })).toBeEnabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain(password);
    expect(JSON.stringify(localStorage)).not.toContain(password);
    expect(JSON.stringify(sessionStorage)).not.toContain(password);
  });

  it("requires explicit reset confirmation and sends the exact Edge payload", async () => {
    const user = renderAt(details);
    await user.click(await screen.findByRole("button", { name: "إعادة تعيين كلمة المرور" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("ستُنهى جلساته الحالية");
    await enterPasswords(user, dialog, password);
    expect(requests("employee-account-admin")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "تأكيد الإجراء" }));
    expect(await screen.findByText("تم تعيين كلمة المرور الجديدة وإنهاء جلسات الموظف.")).toBeInTheDocument();
    expect(payload(requests("employee-account-admin")[0]![1])).toEqual({ action: "reset_password", employee_id: id, password });
  });

  it("deactivates and reactivates through the Edge Function and invalidates the cached directory", async () => {
    const user = renderAt(directory);
    await user.click(await screen.findByRole("link", { name: employeeName }));
    await user.click(await screen.findByRole("button", { name: "تعطيل الموظف" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "إلغاء" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "تأكيد الإجراء" }));
    await screen.findByText("تم تعطيل الموظف.");
    expect(await screen.findByText("حساب معطّل")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إعادة تعيين كلمة المرور" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "إعادة تنشيط الموظف" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "تأكيد الإجراء" }));
    await screen.findByText("تمت إعادة تنشيط الموظف.");
    await user.click(screen.getByRole("link", { name: "العودة إلى الموظفين" }));
    await screen.findByRole("table");
    await waitFor(() => expect(requests("employees", "GET")).toHaveLength(2));
    expect(requests("employee-account-admin").map(([, init]) => payload(init))).toEqual([
      { action: "set_active", employee_id: id, is_active: false }, { action: "set_active", employee_id: id, is_active: true },
    ]);
  });

  it("holds all account changes after a partial failure until a fresh read succeeds", async () => {
    const user = renderAt(details);
    await user.click(await screen.findByRole("button", { name: "تعطيل الموظف" }));
    network.mockImplementationOnce(async () => {
      row = { ...row, is_active: false, account: { is_active: false } };
      return json({ error: "portal_access_disabled_auth_ban_pending_retry" }, 502);
    }).mockResolvedValueOnce(json({ code: "PGRST001", message: "private fixture" }, 503));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "تأكيد الإجراء" }));
    const refresh = await screen.findByRole("button", { name: "تحديث حالة الحساب" });
    expect(screen.queryByRole("button", { name: "إعادة تنشيط الموظف" })).not.toBeInTheDocument();
    expect(requests("employee-account-admin")).toHaveLength(1);
    await user.click(refresh);
    await user.click(await screen.findByRole("button", { name: "استكمال تعطيل حساب الدخول" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "تأكيد الإجراء" }));
    expect(await screen.findByText("تم استكمال تعطيل حساب الدخول.")).toBeInTheDocument();
    expect(requests("employee-account-admin").map(([, init]) => payload(init))).toEqual([
      { action: "set_active", employee_id: id, is_active: false }, { action: "set_active", employee_id: id, is_active: false },
    ]);
  });

  it("blocks recreation when failed linking requires backend cleanup", async () => {
    row.account = null;
    const user = renderAt(details);
    await user.click(await screen.findByRole("button", { name: "إنشاء حساب دخول" }));
    const dialog = screen.getByRole("dialog");
    await enterPasswords(user, dialog, password);
    network.mockResolvedValueOnce(json({ error: "account_link_failed_admin_cleanup_required" }, 502));
    await user.click(within(dialog).getByRole("button", { name: "إنشاء حساب دخول" }));
    expect(await screen.findByText(/يلزم أن يراجع مسؤول النظام/u)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "إنشاء حساب دخول" })).not.toBeInTheDocument();
    expect(requests("employee-account-admin")).toHaveLength(1);
    expect(requests("employee_dashboard_summary")).toHaveLength(2);
  });

  it("denies direct HR details to an employee without a data request", async () => {
    service.verify.mockResolvedValue({ ok: true, value: {
      status: "authorized", profile: { role: "employee", userId: identity.userId, employeeId: id },
    } });
    renderAt(details);
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });

  it("cancels stale HR requests on account switching and removes HR data after session expiration", async () => {
    let finish!: (data: Response) => void;
    network.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    renderAt(directory);
    await waitFor(() => expect(requests("employees")).toHaveLength(1));
    const signal = requests("employees")[0]?.[1]?.signal;
    row.full_name = "موظف الجلسة التالية";
    act(() => emit(nextIdentity, false));
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByText(row.full_name)).toBeInTheDocument();
    await act(async () => finish(json([linkedRow])));
    expect(screen.queryByText(employeeName)).not.toBeInTheDocument();
    act(() => emit(null, false));
    expect(await screen.findByText("انتهت الجلسة. سجّل الدخول مجدداً.")).toBeInTheDocument();
    expect(screen.queryByText(row.full_name)).not.toBeInTheDocument();
  });
});

describe("HR employee field and account validation", () => {
  it("requires name and creation code, preserving significant leading zeros", () => {
    expect(validateEmployee({ employee_code: " ", full_name: " " }, true)).toEqual({
      employee_code: "أدخل كود الموظف.", full_name: "أدخل الاسم الكامل.",
    });
    expect(validateEmployee({ employee_code: "000A17", full_name: "اسم تجريبي" }, true)).toEqual({
      employee_code: undefined, full_name: undefined,
    });
  });

  it("enforces password length, exact confirmation, and the UTF-8 limit", () => {
    expect(validatePassword("a".repeat(11), "a".repeat(11)).password).toBeTruthy();
    expect(validatePassword("a".repeat(12), "a".repeat(12))).toEqual({ password: undefined, confirmation: undefined });
    expect(validatePassword("ش".repeat(36), "ش".repeat(36)).password).toBeUndefined();
    expect(validatePassword("ش".repeat(37), "ش".repeat(37)).password).toBeTruthy();
    expect(validatePassword(password, password + " ").confirmation).toBeTruthy();
  });

  it("maps a lost network response to state review and strips provider error text", () => {
    expect(accountFailure("deactivate", new AccountRequestError(0, "private fixture"))).toMatchObject({
      kind: "error", mayNeedBan: true,
    });
    expect(accountFailure("reset_password", new AccountRequestError(500, "private fixture")).message)
      .not.toContain("private fixture");
  });
});
