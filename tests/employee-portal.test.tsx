import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";
import type { Database } from "@/shared/types/database";
import { formatNumber } from "@/shared/lib/formatters";
import {
  balance, dashboard, employee, employeeCode, employeeId, employeeName, leaveRows,
  monthly, otherEmployeeId, overtimeRows, usageRows, yearly,
} from "./fixtures/employee-data";

const network = vi.hoisted(() => vi.fn<typeof fetch>());

vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://employee-fixture.example.test", "sb_publishable_employee_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "phase-03-fixture" },
    global: { fetch: network },
  }) };
});

vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));

const service = vi.mocked(authApi!);
const identity = { userId: "fixture-auth-a", accessToken: "fixture-access-a" };
const nextIdentity = { userId: "fixture-auth-b", accessToken: "fixture-access-b" };
let emit: Parameters<AuthService["subscribe"]>[0];

function json(body: object, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function urlOf(input: Parameters<typeof fetch>[0]) {
  return new URL(input instanceof Request ? input.url : input);
}

const pathOf = (input: Parameters<typeof fetch>[0]) => urlOf(input).pathname.split("/").at(-1);
const requestsFor = (name: string) => network.mock.calls.filter(([input]) => pathOf(input) === name);
const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body));

async function fixture(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const url = urlOf(input);
  const name = pathOf(input);
  if (name === "employee_dashboard_summary") {
    const { p_year, p_month } = bodyOf(init);
    return json([{ ...dashboard, reporting_year: p_year, reporting_month: p_month }]);
  }
  if (name === "employees") return json([employee]);
  if (name === "leave_balance_summary") return json([balance]);
  if (name === "leave_entries") {
    const type = url.searchParams.get("leave_type")?.slice(3);
    const reporting = url.searchParams.get("reporting_period")?.slice(3);
    const precision = url.searchParams.get("period_precision");
    return json(leaveRows.filter((row) =>
      (!type || row.leave_type === type) && (!reporting || row.reporting_period === reporting)
      && (precision !== "eq.year" || row.period_precision === "year")
      && (precision !== "neq.year" || row.period_precision !== "year"),
    ));
  }
  if (name === "leave_usage_by_period") return json(usageRows);
  if (name === "overtime_monthly_summary") return json([monthly]);
  if (name === "overtime_yearly_summary") return json([yearly]);
  if (name === "overtime_entry_amounts") return json(overtimeRows);
  throw new Error("Unexpected employee fixture endpoint.");
}

function renderAt(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  const select = screen.getByRole("combobox", { name: label });
  select.focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  network.mockReset().mockImplementation(fixture);
  Object.values(service).forEach((method) => method.mockReset());
  service.restore.mockResolvedValue({ ok: true, value: identity });
  service.verify.mockImplementation(async (session) => ({
    ok: true, value: {
      status: "authorized", profile: {
        role: "employee", userId: session.userId,
        employeeId: session.userId === nextIdentity.userId ? otherEmployeeId : employeeId,
      },
    },
  }));
  service.subscribe.mockImplementation((listener) => {
    emit = listener;
    return () => undefined;
  });
});

describe("employee portal with intercepted Supabase requests", () => {
  it("loads the complete dashboard and uses only the verified employee ID", async () => {
    renderAt("/employee?year=2026&month=12&employeeId=fixture-url-employee");
    expect(await screen.findByRole("heading", { name: employeeName }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(employeeCode)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText(employee.job_title)).toBeInTheDocument();
    expect(screen.getByText(formatNumber(12.5))).toBeInTheDocument();
    expect(screen.getByText(formatNumber(600))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "تفاصيل الإجازات" })).toHaveAttribute("href", "/employee/leave?year=2026");
    expect(screen.getByRole("link", { name: "تفاصيل العمل الإضافي" })).toHaveAttribute("href", "/employee/overtime?year=2026&month=12");
    expect(requestsFor("employee_dashboard_summary")).toHaveLength(1);
    expect(bodyOf(requestsFor("employee_dashboard_summary")[0]?.[1])).toEqual({
      p_year: 2026, p_month: "2026-12-01", p_employee_id: employeeId,
    });
  });

  it.each([
    { value: null, indicator: "لم يتم تحديد رصيد الإجازات", hasEntitlement: false },
    { value: 0, indicator: formatNumber(0), hasEntitlement: true },
    { value: -4.5, indicator: "الرصيد بالسالب", hasEntitlement: true },
  ])("renders a remaining balance of $value distinctly", async ({ value, indicator, hasEntitlement }) => {
    network.mockImplementation((input, init) => pathOf(input) === "employee_dashboard_summary"
      ? Promise.resolve(json([{ ...dashboard, remaining_days: value, has_leave_entitlement: hasEntitlement,
        is_overdrawn: value !== null && value < 0 }]))
      : fixture(input, init));
    renderAt("/employee?year=2026&month=12");
    const section = await screen.findByRole("region", { name: "الإجازات · ٢٠٢٦" });
    expect(within(section).getByText(indicator)).toBeInTheDocument();
    if (value !== null) expect(within(section).getByRole("status")).toHaveTextContent(formatNumber(value));
  });

  it("changes month and year together and requests a new reporting period", async () => {
    const user = userEvent.setup();
    renderAt("/employee?year=2026&month=12");
    await screen.findByText(employeeName);
    const yearField = screen.getByRole("spinbutton", { name: "السنة" });
    await user.clear(yearField);
    await user.type(yearField, "2025");
    await choose(user, "الشهر", "فبراير");
    await user.click(screen.getByRole("button", { name: "عرض الفترة" }));
    expect(await screen.findByRole("heading", { name: "فبراير ٢٠٢٥" })).toBeInTheDocument();
    expect(requestsFor("employee_dashboard_summary").map(([, init]) => bodyOf(init))).toEqual([
      { p_year: 2026, p_month: "2026-12-01", p_employee_id: employeeId },
      { p_year: 2025, p_month: "2025-02-01", p_employee_id: employeeId },
    ]);
  });

  it("renders exact, monthly and yearly leave records and filters the reads by type and period", async () => {
    const user = userEvent.setup();
    renderAt("/employee/leave?year=2026&employee_id=fixture-other");
    const table = await screen.findByRole("table", { name: "سجل الإجازات" });
    expect(within(table).getByText("بتواريخ محددة")).toBeInTheDocument();
    expect(within(table).getByText("سجل شهري")).toBeInTheDocument();
    expect(within(table).getByText("سجل سنوي")).toBeInTheDocument();
    expect(within(table).getByText("ديسمبر ٢٠٢٦")).toBeInTheDocument();
    expect(within(table).getByText("٢٠٢٦", { exact: true })).toBeInTheDocument();
    expect(within(table).queryByText("١ يناير ٢٠٢٦")).not.toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "إجازات لا تُخصم من الرصيد" })).toHaveTextContent("إصابة عمل");

    await choose(user, "نوع الإجازة", "إجازة عارضة");
    await choose(user, "فترة السجل", "ديسمبر");
    await waitFor(() => {
      const params = urlOf(requestsFor("leave_entries").at(-1)![0]).searchParams;
      expect(params.get("leave_type")).toBe("eq.casual");
      expect(params.get("reporting_period")).toBe("eq.2026-12-01");
      expect(params.get("period_precision")).toBe("neq.year");
      expect(params.get("employee_id")).toBe(`eq.${employeeId}`);
      expect(params.get("is_cancelled")).toBe("eq.false");
    });
    expect(within(await screen.findByRole("table", { name: "سجل الإجازات" })).queryByText("سجل سنوي")).not.toBeInTheDocument();
  });

  it("loads the independently grouped usage view when expanded", async () => {
    const user = userEvent.setup();
    renderAt("/employee/leave?year=2026&period=year");
    await screen.findByRole("table", { name: "سجل الإجازات" });
    expect(requestsFor("leave_usage_by_period")).toHaveLength(0);
    await user.click(screen.getByText("ملخص الاستخدام حسب الفترة"));
    expect(await screen.findByRole("table", { name: "ملخص استخدام الإجازات" })).toBeInTheDocument();
    expect(urlOf(requestsFor("leave_usage_by_period")[0]![0]).searchParams.get("period_kind")).toBe("eq.year");
  });

  it("keeps monthly and annual earnings partial and displays the historical amount and rate from the view", async () => {
    const user = userEvent.setup();
    renderAt("/employee/overtime?year=2026&month=12");
    const history = await screen.findByRole("table", { name: "سجل العمل الإضافي اليومي" });
    const ratedRow = within(history).getByRole("row", { name: /١٢ ديسمبر/u });
    expect(within(ratedRow).getByText(formatNumber(30))).toBeInTheDocument();
    expect(within(ratedRow).getByText(formatNumber(120))).toBeInTheDocument();
    expect(within(history).getByText("لم يُحسب بعد")).toBeInTheDocument();
    expect(within(await screen.findByRole("region", { name: "سعر الساعة الحالي" })).getByText(formatNumber(34))).toBeInTheDocument();
    expect(screen.getAllByText("غير مكتمل")).toHaveLength(2);
    expect(screen.getAllByText("ساعات دون سعر محدد")).toHaveLength(2);
    const params = urlOf(requestsFor("overtime_entry_amounts")[0]![0]).searchParams;
    expect(params.getAll("work_date")).toEqual(["gte.2026-12-01", "lte.2026-12-31"]);
    await user.click(screen.getAllByRole("link", { name: "بياناتي" })[0]!);
    expect(await screen.findByRole("heading", { name: employeeName })).toBeInTheDocument();
    expect(requestsFor("employees")).toHaveLength(1);
  });

  it("shows real zero totals and an empty daily history for a month without records", async () => {
    network.mockImplementation((input, init) => ["overtime_monthly_summary", "overtime_yearly_summary", "overtime_entry_amounts"]
      .includes(pathOf(input) ?? "") ? Promise.resolve(json([])) : fixture(input, init));
    renderAt("/employee/overtime?year=2026&month=12");
    await screen.findByText("لا توجد سجلات في هذه الفترة");
    const summary = screen.getByRole("region", { name: "ديسمبر ٢٠٢٦" });
    await waitFor(() => expect(within(summary).getAllByText(formatNumber(0))).toHaveLength(2));
    expect(screen.queryByText("غير مكتمل")).not.toBeInTheDocument();
  });

  it("uses server pagination for history and resets it when the reporting period changes", async () => {
    const user = userEvent.setup();
    network.mockImplementation((input, init) => {
      if (pathOf(input) !== "overtime_entry_amounts") return fixture(input, init);
      const offset = Number(urlOf(input).searchParams.get("offset"));
      return Promise.resolve(json(offset ? overtimeRows : Array.from({ length: 21 }, (_, i) => ({ ...overtimeRows[0], id: `fixture-${i}` }))));
    });
    renderAt("/employee/overtime?year=2026&month=12");
    await user.click(await screen.findByRole("button", { name: "التالي" }));
    const pagination = await screen.findByRole("navigation", { name: "صفحات السجل" });
    expect(within(pagination).getByText("صفحة ٢")).toBeInTheDocument();
    expect(urlOf(requestsFor("overtime_entry_amounts").at(-1)![0]).searchParams.get("offset")).toBe("20");

    await choose(user, "الشهر", "نوفمبر");
    await user.click(screen.getByRole("button", { name: "عرض الفترة" }));
    const firstPage = await screen.findByRole("navigation", { name: "صفحات السجل" });
    expect(within(firstPage).getByText("صفحة ١")).toBeInTheDocument();
    const params = urlOf(requestsFor("overtime_entry_amounts").at(-1)![0]).searchParams;
    expect(params.get("offset")).toBe("0");
    expect(params.getAll("work_date")).toEqual(["gte.2026-11-01", "lte.2026-11-30"]);
  });

  it("allows retry after a temporary failure and avoids duplicating the protected read", async () => {
    const user = userEvent.setup();
    network.mockResolvedValueOnce(json({ code: "PGRST001", message: "private fixture detail" }, 503))
      .mockResolvedValueOnce(json({ code: "PGRST001", message: "private fixture detail" }, 503));
    renderAt("/employee?year=2026&month=12");
    expect(await screen.findByRole("alert", {}, { timeout: 3500 })).toHaveTextContent("تعذر تحميل البيانات");
    expect(screen.queryByText("private fixture detail")).not.toBeInTheDocument();
    expect(requestsFor("employee_dashboard_summary")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(await screen.findByText(employeeName)).toBeInTheDocument();
    expect(requestsFor("employee_dashboard_summary")).toHaveLength(3);
  });

  it("denies a protected-data response and never fetches employee data for HR", async () => {
    network.mockResolvedValueOnce(json({ code: "42501", message: "private fixture detail" }, 403));
    const protectedRead = renderAt("/employee");
    expect(await screen.findByText("غير مصرح لك بالوصول")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إعادة المحاولة" })).not.toBeInTheDocument();
    protectedRead.unmount();

    network.mockClear();
    service.verify.mockResolvedValue({ ok: true, value: {
      status: "authorized", profile: { role: "hr", userId: identity.userId },
    } });
    renderAt("/employee/leave");
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });

  it("shows a read-only profile, then hides it on logout without exposing technical identifiers", async () => {
    const user = userEvent.setup();
    service.signOut.mockResolvedValue({ ok: true, value: null });
    renderAt("/employee/profile");
    expect(await screen.findByRole("heading", { name: employeeName })).toBeInTheDocument();
    expect(screen.getByText("نشط")).toBeInTheDocument();
    expect(screen.queryByText(employeeId)).not.toBeInTheDocument();
    expect(screen.queryByText(/employee-portal\.invalid/u)).not.toBeInTheDocument();
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "تسجيل الخروج" }));
    expect(await screen.findByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
    expect(screen.queryByText(employeeName)).not.toBeInTheDocument();
  });

  it("cancels the previous employee request, renders only the next account, and removes it when the session expires", async () => {
    let finishPrevious!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { finishPrevious = resolve; });
    network.mockImplementation((input, init) => {
      if (pathOf(input) === "employee_dashboard_summary") {
        return bodyOf(init).p_employee_id === employeeId ? pending
          : Promise.resolve(json([{ ...dashboard, employee_id: otherEmployeeId, full_name: "موظف اختباري آخر" }]));
      }
      return fixture(input, init);
    });
    renderAt("/employee?year=2026&month=12");
    await waitFor(() => expect(requestsFor("employee_dashboard_summary")).toHaveLength(1));
    const previous = requestsFor("employee_dashboard_summary")[0]?.[1]?.signal;
    act(() => emit(nextIdentity, false));
    expect(previous?.aborted).toBe(true);
    expect(await screen.findByText("موظف اختباري آخر")).toBeInTheDocument();
    await act(async () => finishPrevious(json([dashboard])));
    expect(screen.queryByText(employeeName)).not.toBeInTheDocument();

    act(() => emit(null, false));
    expect(await screen.findByText("انتهت الجلسة. سجّل الدخول مجدداً.")).toBeInTheDocument();
    expect(screen.queryByText("موظف اختباري آخر")).not.toBeInTheDocument();
  });
});
