import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/App";
import { authApi } from "@/features/auth/api/auth-api";
import type { AuthService } from "@/features/auth/types";

vi.mock("@/features/auth/api/auth-api", () => ({
  authApi: {
    restore: vi.fn(),
    signIn: vi.fn(),
    verify: vi.fn(),
    signOut: vi.fn(),
    subscribe: vi.fn(),
  },
}));

const service = vi.mocked(authApi!);
const employee = { userId: "fixture-employee", accessToken: "fixture-employee-token" };
const hr = { userId: "fixture-hr", accessToken: "fixture-hr-token" };
const employeeAccess = {
  status: "authorized", profile: { userId: employee.userId, role: "employee", employeeId: "fixture-link" },
} as const;
const hrAccess = { status: "authorized", profile: { userId: hr.userId, role: "hr" } } as const;
let notifySession: Parameters<AuthService["subscribe"]>[0];

function restoreRole(role: "employee" | "hr") {
  service.restore.mockResolvedValue({ ok: true, value: role === "employee" ? employee : hr });
  service.verify.mockResolvedValue({ ok: true, value: role === "employee" ? employeeAccess : hrAccess });
}

function renderAt(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

beforeEach(() => {
  localStorage.clear();
  Object.values(service).forEach((method) => method.mockReset());
  service.restore.mockResolvedValue({ ok: true, value: null });
  service.subscribe.mockImplementation((listener) => {
    notifySession = listener;
    return vi.fn();
  });
});

describe("phase-one routes", () => {
  it("redirects the root to the Arabic login form", async () => {
    renderAt("/");
    const heading = await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول" });
    expect(heading).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "كود الموظف" })).toHaveAttribute("dir", "ltr");
    expect(document.title).toBe("تسجيل الدخول | بوابة الموظفين");
  });

  it("keeps employee navigation within its section and focuses the new heading", async () => {
    restoreRole("employee");
    const user = userEvent.setup();
    renderAt("/employee");
    const links = await screen.findAllByRole("link", { name: "إجازاتي" });
    await user.click(links[0]!);
    expect(screen.getByRole("heading", { name: "إجازاتي" })).toHaveFocus();
    for (const link of screen.getAllByRole("link", { name: "إجازاتي" })) {
      expect(link).toHaveAttribute("aria-current", "page");
    }
    expect(screen.queryByRole("link", { name: "الموظفون" })).not.toBeInTheDocument();
  });

  it("renders the HR employee not-found state without displaying an invalid identifier", async () => {
    restoreRole("hr");
    renderAt("/hr/employees/example-id");
    expect(await screen.findByRole("heading", { name: "تفاصيل الموظف" })).toBeInTheDocument();
    expect(await screen.findByText("لم يتم العثور على الموظف.", {}, { timeout: 4000 })).toBeInTheDocument();
    const parentLink = screen.getByRole("link", { name: "الموظفون" });
    expect(parentLink).toHaveAttribute("data-active", "true");
    expect(parentLink).not.toHaveAttribute("aria-current");
    expect(screen.queryByText(/example-id/u)).not.toBeInTheDocument();
  });

  it.each([
    ["/403", "غير مصرح لك بالوصول"],
    ["/employee/unknown", "الصفحة غير موجودة"],
  ])("provides Arabic route feedback for %s", (path, title) => {
    renderAt(path);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "العودة إلى تسجيل الدخول" })).toHaveAttribute("href", "/login");
  });

  it("defaults to light and keeps the selected theme across renders", async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt("/login");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");

    const toggle = screen.getByRole("button", { name: "الوضع الداكن" });
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    unmount();
    renderAt("/hr");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});

describe("Phase 02 authorization", () => {
  it("sends an unauthenticated direct HR request to login without mounting HR navigation", async () => {
    renderAt("/hr/employees");
    expect(screen.queryByRole("link", { name: "الموظفون" })).not.toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: "كود الموظف" })).toBeInTheDocument();
    expect(service.verify).not.toHaveBeenCalled();
  });

  it.each([
    { identity: employee, access: employeeAccess, deniedPath: "/hr/employees", allowedPath: "/employee" },
    { identity: hr, access: hrAccess, deniedPath: "/employee/leave", allowedPath: "/hr" },
  ])("rejects a cross-role direct request to $deniedPath", async ({ identity, access, deniedPath, allowedPath }) => {
    service.restore.mockResolvedValue({ ok: true, value: identity });
    service.verify.mockResolvedValue({ ok: true, value: access });
    renderAt(deniedPath);

    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "العودة إلى بوابتي" })).toHaveAttribute("href", allowedPath);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it.each([
    ["missing", "لم يُربط حسابك بملف في البوابة."],
    ["inactive", "حسابك غير نشط."],
    ["unlinked", "حسابك غير مرتبط بموظف."],
    ["forbidden", "حسابك لا يملك صلاحية دخول البوابة."],
  ] as const)("keeps a %s profile outside protected layouts", async (reason, message) => {
    service.restore.mockResolvedValue({ ok: true, value: employee });
    service.verify.mockResolvedValue({ ok: true, value: { status: "denied", reason } });
    renderAt("/employee");

    expect(await screen.findByText(message, { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("returns an expired session to login with an Arabic explanation", async () => {
    service.restore.mockResolvedValue({ ok: true, value: employee });
    service.verify.mockResolvedValue({ ok: false, error: { kind: "expired", code: "fixture-only" } });
    renderAt("/employee");

    expect(await screen.findByText("انتهت الجلسة. سجّل الدخول مجدداً.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "كود الموظف" })).toBeInTheDocument();
    expect(screen.queryByText("fixture-only")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("retries temporary verification failure on the original route", async () => {
    const user = userEvent.setup();
    restoreRole("employee");
    service.verify.mockResolvedValueOnce({ ok: false, error: { kind: "temporary" } });
    renderAt("/employee/leave");

    expect(await screen.findByRole("alert")).toHaveTextContent("تعذر الاتصال للتحقق من الجلسة");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(await screen.findByRole("heading", { name: "إجازاتي" })).toHaveFocus();
  });

  it("hides protected navigation at logout and returns to login after the response", async () => {
    const user = userEvent.setup();
    restoreRole("hr");
    let complete!: (result: Awaited<ReturnType<AuthService["signOut"]>>) => void;
    service.signOut.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    renderAt("/hr");

    await user.click(await screen.findByRole("button", { name: "تسجيل الخروج" }));
    expect(screen.getByRole("status")).toHaveTextContent("جارٍ تسجيل الخروج");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await act(async () => complete({ ok: true, value: null }));
    expect(await screen.findByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
  });

  it("keeps protected routes closed when logout fails until retry succeeds", async () => {
    const user = userEvent.setup();
    restoreRole("employee");
    service.signOut.mockResolvedValueOnce({ ok: false, error: { kind: "temporary" } })
      .mockResolvedValueOnce({ ok: true, value: null });
    renderAt("/employee");

    await user.click(await screen.findByRole("button", { name: "تسجيل الخروج" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("تعذر إتمام تسجيل الخروج");
    await act(async () => notifySession(employee, true));
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(await screen.findByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
  });

  it("offers a new login after signing out from the cross-role denial page", async () => {
    const user = userEvent.setup();
    restoreRole("employee");
    service.signOut.mockResolvedValue({ ok: true, value: null });
    renderAt("/hr/employees");
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "تسجيل الخروج" }));
    expect(await screen.findByRole("heading", { name: "تسجيل الدخول" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("removes the previous layout immediately on an account switch", async () => {
    restoreRole("hr");
    renderAt("/hr");
    await screen.findByRole("heading", { name: "لوحة التحكم" });
    service.verify.mockResolvedValue({ ok: true, value: employeeAccess });

    act(() => notifySession(employee, false));
    expect(screen.queryByRole("link", { name: "الموظفون" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "غير مصرح لك بالوصول" })).toBeInTheDocument();
  });
});

describe("Phase 02 login", () => {
  it("passes the employee code and unchanged password to the auth service", async () => {
    const user = userEvent.setup();
    service.signIn.mockResolvedValue({ ok: true, value: employee });
    service.verify.mockResolvedValue({ ok: true, value: employeeAccess });
    renderAt("/login");

    await user.type(await screen.findByRole("textbox", { name: "كود الموظف" }), " 00Ab ");
    await user.type(screen.getByLabelText("كلمة المرور"), " fixture ");
    await user.click(screen.getByRole("button", { name: "تسجيل الدخول" }));

    expect(service.signIn).toHaveBeenCalledWith({ method: "employee", identifier: " 00Ab ", password: " fixture " });
    expect(await screen.findByRole("heading", { name: "الرئيسية" })).toBeInTheDocument();
  });

  async function chooseHr(user: ReturnType<typeof userEvent.setup>) {
    const selector = await screen.findByRole("combobox", { name: "نوع الحساب" });
    selector.focus();
    await user.keyboard("{Enter}");
    const option = await screen.findByRole("option", { name: "الموارد البشرية" });
    await user.click(option);
  }

  it.each([
    { identity: hr, access: hrAccess, heading: "لوحة التحكم" },
    { identity: employee, access: employeeAccess, heading: "الرئيسية" },
  ])("uses the verified role after email login and opens $heading", async ({ identity, access, heading }) => {
    const user = userEvent.setup();
    service.signIn.mockResolvedValue({ ok: true, value: identity });
    service.verify.mockResolvedValue({ ok: true, value: access });
    renderAt("/login");

    await chooseHr(user);
    await user.type(screen.getByRole("textbox", { name: "البريد الإلكتروني" }), "fixture@example.test");
    await user.type(screen.getByLabelText("كلمة المرور"), "fixture-password");
    await user.click(screen.getByRole("button", { name: "تسجيل الدخول" }));

    expect(service.signIn).toHaveBeenCalledWith({
      method: "hr", identifier: "fixture@example.test", password: "fixture-password",
    });
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("validates Arabic employee and HR fields without calling the auth service", async () => {
    const user = userEvent.setup();
    renderAt("/login");
    const submit = await screen.findByRole("button", { name: "تسجيل الدخول" });
    await user.click(submit);
    expect(screen.getByRole("textbox", { name: "كود الموظف" })).toHaveFocus();
    expect(screen.getByText("أدخل كلمة المرور.")).toBeInTheDocument();

    await chooseHr(user);
    const email = screen.getByRole("textbox", { name: "البريد الإلكتروني" });
    await user.type(email, "invalid-email");
    await user.click(submit);
    expect(email).toHaveAccessibleDescription("أدخل بريداً إلكترونياً صالحاً.");
    expect(service.signIn).not.toHaveBeenCalled();
  });

  it("blocks duplicate submits and displays a generic credentials error", async () => {
    const user = userEvent.setup();
    let complete!: (result: Awaited<ReturnType<AuthService["signIn"]>>) => void;
    service.signIn.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    renderAt("/login");
    await user.type(await screen.findByRole("textbox", { name: "كود الموظف" }), "001");
    await user.type(screen.getByLabelText("كلمة المرور"), "fixture-password");
    await user.dblClick(screen.getByRole("button", { name: "تسجيل الدخول" }));
    expect(screen.getByRole("button", { name: "جارٍ تسجيل الدخول…" })).toBeDisabled();
    expect(service.signIn).toHaveBeenCalledOnce();
    await act(async () => complete({ ok: false, error: { kind: "credentials", code: "invalid_credentials" } }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("تحقق من بيانات الحساب"));
    expect(screen.queryByText("invalid_credentials")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تسجيل الدخول" })).toBeEnabled();
    expect(service.verify).not.toHaveBeenCalled();
  });
});
