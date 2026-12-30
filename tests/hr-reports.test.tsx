import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";
import type { Database } from "@/shared/types/database";
import { parseDashboard, readReport, type ReportFilters } from "@/features/reports/api";
import { dashboard } from "./fixtures/employee-data";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://reports-fixture.example.test", "sb_publishable_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: network },
  }) };
});
vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: { restore: vi.fn(), verify: vi.fn(), subscribe: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));
const identity = { userId: "hr-report-fixture", accessToken: "fixture-access" };
const auth = vi.mocked(authApi!);
let listener: Parameters<AuthService["subscribe"]>[0];
const requests = (endpoint: string) => network.mock.calls.filter(([input]) =>
  new URL(input instanceof Request ? input.url : input).pathname.endsWith("/" + endpoint));
const totals = {
  employees: { total_count: 4, active_count: 3, inactive_count: 1, scope_count: 3, missing_profile_count: 1, inactive_profile_count: 0 },
  leave: { entitlement_count: 2, missing_entitlement_count: 1, overdrawn_count: 1, known_remaining_days: -0.5, complete_remaining_days: null },
  overtime: { missing_active_policy_count: 1,
    month: { employee_count: 1, entry_count: 2, hours: 3, unrated_hours: 1, known_amount: 10, total_amount: null },
    year: { entry_count: 4, hours: 6, unrated_hours: 1, known_amount: 40, total_amount: null } },
};
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

beforeAll(async () => { await Promise.all([import("@/features/reports/Dashboard"), import("@/features/reports/Reports")]); });
beforeEach(() => {
  network.mockReset().mockImplementation(async (input) => {
    const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
    if (endpoint === "hr_dashboard_summary") return reply(totals);
    if (endpoint === "employee_dashboard_summary") return reply([dashboard]);
    return reply([]);
  });
  auth.restore.mockReset().mockResolvedValue({ ok: true, value: identity });
  auth.verify.mockReset().mockResolvedValue({ ok: true, value: { status: "authorized", profile: { role: "hr", userId: identity.userId } } });
  auth.subscribe.mockReset().mockImplementation((callback) => { listener = callback; return () => undefined; });
});
function visit(path: string) {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return userEvent.setup();
}

function HistoryControls() {
  const navigate = useNavigate();
  return <><button onClick={() => navigate(-1)}>رجوع الاختبار</button><button onClick={() => navigate(1)}>تقدم الاختبار</button></>;
}

describe("HR dashboard and reports", () => {
  it("sends search, missing entitlement and negative/zero balance filters to the server", async () => {
    const filters: ReportFilters = { year: 2026, month: 12, kind: "leave", annual: false,
      status: "inactive", search: "QA-00", account: "all", entitlement: "missing",
      policy: "all", balance: "overdrawn", policyId: "", activity: "all", page: 1 };
    await readReport(filters, new AbortController().signal);
    const request = requests("employee_dashboard_summary")[0];
    if (!request) throw new Error("Missing report request");
    const url = new URL(request[0] instanceof Request ? request[0].url : request[0]);
    expect(url.searchParams.get("is_active")).toBe("eq.false");
    expect(url.searchParams.get("has_leave_entitlement")).toBe("eq.false");
    expect(url.searchParams.get("is_overdrawn")).toBe("eq.true");
    expect(url.searchParams.get("or")).toContain("employee_code.imatch");
    await readReport({ ...filters, entitlement: "assigned", balance: "zero" }, new AbortController().signal);
    const second = requests("employee_dashboard_summary")[1];
    if (!second) throw new Error("Missing report request");
    const secondUrl = new URL(second[0] instanceof Request ? second[0].url : second[0]);
    expect(secondUrl.searchParams.get("remaining_days")).toBe("eq.0");
  });
  it("preserves genuine zero totals and rejects incomplete response structures", () => {
    const zero = { entry_count: 0, hours: 0, unrated_hours: 0, known_amount: 0, total_amount: 0 };
    expect(parseDashboard({ ...totals, leave: { ...totals.leave, complete_remaining_days: 0 },
      overtime: { missing_active_policy_count: 0, month: { ...zero, employee_count: 0 }, year: zero } }))
      .toMatchObject({ remaining: 0, monthly: { total: 0 }, yearly: { total: 0 } });
    expect(() => parseDashboard({ employees: {} })).toThrow();
  });
  it("shows incomplete totals and submits the requested scope and period", async () => {
    const user = visit("/hr?year=2026&month=12");
    expect(await screen.findByText("غير مكتمل لغياب أرصدة")).toBeVisible();
    expect(screen.getAllByText("غير مكتمل")).toHaveLength(2);
    expect(screen.getByText("إجمالي الموظفين")).toBeVisible();
    expect(screen.getByText("موظفون بدون حساب دخول")).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "تضمين الموظفين غير النشطين" }));
    await waitFor(() => expect(requests("hr_dashboard_summary")).toHaveLength(2));
    expect(JSON.parse(String(requests("hr_dashboard_summary")[1]?.[1]?.body))).toEqual({
      p_year: 2026, p_month: "2026-12-01", p_include_inactive: true,
    });
  });

  it("carries period, scope and relevant filters into dashboard drill-down links", async () => {
    visit("/hr?year=2026&month=12&status=all");
    expect(await screen.findByRole("link", { name: /موظفون بدون حساب دخول/u })).toHaveAttribute("href",
      "/hr/employees?year=2026&month=12&account=unlinked&status=all");
    expect(screen.getByRole("link", { name: /موظفون بدون رصيد إجازات محدد/u })).toHaveAttribute("href",
      "/hr/reports?year=2026&month=12&status=all&report=leave&entitlement=missing");
    expect(screen.getByRole("link", { name: /موظفون بدون سياسة عمل إضافي نشطة/u })).toHaveAttribute("href",
      "/hr/overtime?section=assignments&assignment=missing&year=2026&month=12&employeeStatus=all");
    expect(screen.getByRole("link", { name: /ساعات إضافية بدون سعر محدد/u })).toHaveAttribute("href",
      "/hr/reports?year=2026&month=12&status=all&report=overtime&activity=unrated");
  });

  it("requests a paginated report with server-side filters and annual overtime", async () => {
    visit("/hr/reports?report=overtime&year=2026&month=12&mode=year&status=all&activity=unrated&page=2");
    expect(await screen.findByRole("table", { name: "تقرير العمل الإضافي" })).toBeVisible();
    expect(screen.getByText("تسعير غير مكتمل")).toBeVisible();
    const request = requests("employee_dashboard_summary")[0];
    expect(request).toBeDefined();
    const url = new URL(request![0] instanceof Request ? request![0].url : request![0]);
    expect(url.searchParams.get("year_has_unrated_hours")).toBe("eq.true");
    expect(url.searchParams.get("offset")).toBe("20");
    expect(url.searchParams.get("order")).toBe("full_name.asc,employee_id.asc");
    expect(screen.getByRole("link", { name: "عرض السجلات" })).toHaveAttribute("href",
      "/hr/overtime?year=2026&month=12&employee=fixture-employee-a&status=active&range=year");
  });

  it("prevents employee access to reporting", async () => {
    auth.verify.mockResolvedValue({ ok: true, value: { status: "authorized",
      profile: { role: "employee", userId: identity.userId, employeeId: "fixture" } } });
    visit("/hr/reports");
    await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" });
    expect(requests("employee_dashboard_summary")).toHaveLength(0);
  });

  it("clears sensitive report content when the session expires", async () => {
    visit("/hr/reports?year=2026&month=12");
    await screen.findByRole("table", { name: "تقرير الموظفين" });
    act(() => listener(null, false));
    await screen.findByRole("heading", { name: "تسجيل الدخول" });
    expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument();
  });

  it("shows an empty report and allows retry after a temporary failure", async () => {
    let fail = true;
    network.mockImplementation(async (input) => {
      const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
      if (endpoint === "employee_dashboard_summary" && fail) return reply({ code: "PGRST000" }, 503);
      return reply([]);
    });
    const user = visit("/hr/reports?report=employees");
    const retry = await screen.findByRole("button", { name: "إعادة المحاولة" });
    fail = false;
    await user.click(retry);
    expect(await screen.findByText("لا يوجد موظفون مطابقون للمرشحات.")).toBeVisible();
  });

  it("returns from employee details to the exact report and restores browser history", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    network.mockImplementation(async (input) => {
      const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
      if (endpoint === "employee_dashboard_summary") return reply([{ ...dashboard, employee_id: id }]);
      return reply([]);
    });
    render(<MemoryRouter initialEntries={["/hr/reports?report=overtime&year=2026&month=12&mode=year&status=all&activity=unrated&page=2"]}>
      <HistoryControls /><App />
    </MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("link", { name: dashboard.full_name }));
    expect(await screen.findByRole("link", { name: "العودة إلى التقرير" })).toHaveAttribute("href",
      "/hr/reports?report=overtime&year=2026&month=12&mode=year&status=all&activity=unrated&page=2");
    await user.click(screen.getByRole("link", { name: "العودة إلى التقرير" }));
    await screen.findByRole("table", { name: "تقرير العمل الإضافي" });
    expect(screen.getByText("صفحة ٢")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "رجوع الاختبار" }));
    expect(await screen.findByRole("heading", { name: "تفاصيل الموظف" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "تقدم الاختبار" }));
    expect(await screen.findByRole("table", { name: "تقرير العمل الإضافي" })).toBeVisible();
  });

  it("returns to the default report when the original URL has no search parameters", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    network.mockImplementation(async (input) => {
      const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
      return reply(endpoint === "employee_dashboard_summary" ? [{ ...dashboard, employee_id: id }] : []);
    });
    const user = visit("/hr/reports");
    await user.click(await screen.findByRole("link", { name: dashboard.full_name }));
    expect(await screen.findByRole("link", { name: "العودة إلى التقرير" })).toHaveAttribute("href", "/hr/reports");
  });

  it.each(["/hr?year=2026&month=12", "/hr/reports?year=2026&month=12"])(
    "drops delayed requests after logout at %s", async (path) => {
      const endpoint = path.startsWith("/hr/reports") ? "employee_dashboard_summary" : "hr_dashboard_summary";
      let resolve!: (response: Response) => void;
      let signal: AbortSignal | null | undefined;
      network.mockImplementation(async (input, init) => {
        if (new URL(input instanceof Request ? input.url : input).pathname.endsWith("/" + endpoint)) {
          signal = init?.signal;
          return new Promise<Response>((done) => { resolve = done; });
        }
        return reply([]);
      });
      visit(path);
      await waitFor(() => expect(requests(endpoint)).toHaveLength(1));
      act(() => listener(null, false));
      await screen.findByRole("heading", { name: "تسجيل الدخول" });
      expect(signal?.aborted).toBe(true);
      await act(async () => resolve(reply(endpoint === "hr_dashboard_summary" ? totals : [dashboard])));
      expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument();
      expect(screen.queryByText("عناصر تحتاج إلى مراجعة")).not.toBeInTheDocument();
    },
  );

  it("keeps an old HR report response out of a new HR session", async () => {
    let resolveOld!: (response: Response) => void;
    let first = true;
    network.mockImplementation(async (input) => {
      const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
      if (endpoint === "employee_dashboard_summary") {
        if (first) {
          first = false;
          return new Promise<Response>((done) => { resolveOld = done; });
        }
        return reply([{ ...dashboard, full_name: "موظف اصطناعي للحساب الثاني" }]);
      }
      return reply([]);
    });
    auth.verify.mockImplementation(async (session) => ({ ok: true,
      value: { status: "authorized", profile: { role: "hr", userId: session.userId } } }));
    visit("/hr/reports?year=2026&month=12");
    await waitFor(() => expect(requests("employee_dashboard_summary")).toHaveLength(1));
    act(() => listener({ userId: "fixture-hr-second", accessToken: "fixture-token-second" }, false));
    await screen.findByText("موظف اصطناعي للحساب الثاني");
    await act(async () => resolveOld(reply([dashboard])));
    expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument();
    expect(screen.getByText("موظف اصطناعي للحساب الثاني")).toBeVisible();
  });

  it("keeps a delayed HR response hidden after a role change", async () => {
    let resolveOld!: (response: Response) => void;
    network.mockImplementation(async () => new Promise<Response>((done) => { resolveOld = done; }));
    visit("/hr/reports");
    await waitFor(() => expect(requests("employee_dashboard_summary")).toHaveLength(1));
    auth.verify.mockResolvedValue({ ok: true, value: { status: "authorized",
      profile: { role: "employee", userId: "fixture-employee", employeeId: "fixture-employee-id" } } });
    act(() => listener({ userId: "fixture-employee", accessToken: "fixture-employee-token" }, false));
    await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" });
    await act(async () => resolveOld(reply([dashboard])));
    expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument();
  });

  it("removes report data when an HR profile becomes inactive", async () => {
    visit("/hr/reports");
    await screen.findByRole("table", { name: "تقرير الموظفين" });
    auth.verify.mockResolvedValue({ ok: true, value: { status: "denied", reason: "inactive" } });
    act(() => listener({ ...identity, accessToken: "fixture-renewed-token" }, false));
    await waitFor(() => expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument());
    expect(screen.queryByRole("table", { name: "تقرير الموظفين" })).not.toBeInTheDocument();
  });

  it("discards a late report for the previous reporting year", async () => {
    let resolveOld!: (response: Response) => void;
    let first = true;
    network.mockImplementation(async (input) => {
      const endpoint = new URL(input instanceof Request ? input.url : input).pathname.split("/").at(-1);
      if (endpoint === "employee_dashboard_summary") {
        if (first) {
          first = false;
          return new Promise<Response>((done) => { resolveOld = done; });
        }
        return reply([{ ...dashboard, full_name: "موظف اصطناعي للسنة الجديدة" }]);
      }
      return reply([]);
    });
    const user = visit("/hr/reports?year=2026&month=12");
    await waitFor(() => expect(requests("employee_dashboard_summary")).toHaveLength(1));
    fireEvent.change(screen.getByLabelText("السنة"), { target: { value: "2027" } });
    await user.click(screen.getByRole("button", { name: "عرض الفترة" }));
    await screen.findByText("موظف اصطناعي للسنة الجديدة");
    await act(async () => resolveOld(reply([dashboard])));
    expect(screen.queryByText(dashboard.full_name)).not.toBeInTheDocument();
    const next = requests("employee_dashboard_summary")[1];
    expect(JSON.parse(String(next?.[1]?.body)).p_year).toBe(2027);
  });
});
