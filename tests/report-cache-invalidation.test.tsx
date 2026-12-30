import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLeaveMutation } from "@/features/leave/hooks/useHRLeave";
import { useOvertimeMutation } from "@/features/overtime/hooks/useHROvertime";
import { useSaveEmployee } from "@/features/employees/hooks/useSaveEmployee";
import { useEmployeeAccount } from "@/features/employees/hooks/useEmployeeAccount";
import { AccountRequestError, changeEmployeeAccount } from "@/features/employees/api/account-api";
import { refreshImportData } from "@/features/imports/hooks/import-cache";
import { reportingKey } from "@/features/reports/keys";
import type { LeaveCommand } from "@/features/leave/types";
import type { OvertimeCommand } from "@/features/overtime/types";
import type { Database } from "@/shared/types/database";

const network = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/features/employees/hooks/useHREmployeeQueries", async (original) => {
  const actual = await original<typeof import("@/features/employees/hooks/useHREmployeeQueries")>();
  return { ...actual, useHRActor: () => "fixture-hr",
    employeeDetailsQuery: (actor: string, id: string) => ({
      queryKey: ["hr-employees", actor, "details", id], queryFn: async () => ({ employee_id: id }),
    }) };
});
vi.mock("@/features/employees/api/account-api", async (original) => ({
  ...await original<typeof import("@/features/employees/api/account-api")>(), changeEmployeeAccount: vi.fn(),
}));
vi.mock("@/shared/lib/supabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return { supabase: createClient<Database>("https://cache-fixture.example.test", "sb_publishable_fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: network },
  }) };
});
let revision: number;
let failure: boolean;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  revision = 1;
  failure = false;
  vi.mocked(changeEmployeeAccount).mockReset().mockImplementation(async () => { revision++; });
  network.mockReset().mockImplementation(async () => {
    if (failure) return reply({ code: "22023", message: "fixture failure" }, 400);
    revision++;
    return reply([{ id: "00000000-0000-4000-8000-000000000001" }]);
  });
});

function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cache}>{children}</QueryClientProvider>;
  const key = [...reportingKey("fixture-hr"), "dashboard", 2026, 12, false] as const;
  const report = [...reportingKey("fixture-hr"), "rows", "inactive-report"] as const;
  const unrelated = ["employee", "another-user", "profile"] as const;
  cache.setQueryData(report, 1);
  cache.setQueryData(unrelated, "unchanged");
  const query = renderHook(() => useQuery({ queryKey: key, queryFn: async () => revision }), { wrapper });
  return { cache, wrapper, query, report, unrelated };
}

const person = "00000000-0000-4000-8000-000000000001";
const policy = "00000000-0000-4000-8000-000000000002";
const leaveCommands: LeaveCommand[] = [
  { name: "leave_policy_save", args: { p_policy_id: null, p_name: "سياسة اختبار", p_annual_days: 20, p_is_active: true } },
  { name: "leave_policy_save", args: { p_policy_id: policy, p_name: "سياسة اختبار", p_annual_days: 20, p_is_active: false } },
  { name: "leave_policy_save", args: { p_policy_id: policy, p_name: "سياسة اختبار", p_annual_days: 21, p_is_active: true } },
  { name: "leave_assign_policy", args: { p_employee_ids: [person], p_year: 2026, p_policy_id: policy } },
  { name: "leave_assign_policy", args: { p_employee_ids: [person, policy], p_year: 2026, p_policy_id: policy } },
  { name: "leave_update_year", args: { p_employee_id: person, p_year: 2026, p_carried_forward_days: -1, p_settled_days: 0 } },
  { name: "leave_create_records", args: { p_employee_ids: [person], p_leave_type: "annual", p_start_date: "2026-12-01", p_end_date: "2026-12-01", p_leave_days: 1 } },
  { name: "leave_edit_record", args: { p_entry_id: person, p_leave_type: "annual", p_start_date: "2026-12-01", p_end_date: "2026-12-01", p_leave_days: 1 } },
  { name: "leave_cancel_record", args: { p_entry_id: person } },
];
const overtimeCommands: OvertimeCommand[] = [
  { name: "overtime_policy_save", args: { p_policy_id: null, p_name: "سياسة اختبار", p_hourly_rate: 0, p_is_active: true } },
  { name: "overtime_policy_save", args: { p_policy_id: policy, p_name: "سياسة اختبار", p_hourly_rate: 1, p_is_active: false } },
  { name: "overtime_policy_save", args: { p_policy_id: policy, p_name: "سياسة اختبار", p_hourly_rate: 2, p_is_active: true } },
  { name: "overtime_assign_policy", args: { p_employee_ids: [person], p_policy_id: policy } },
  { name: "overtime_assign_policy", args: { p_employee_ids: [person], p_policy_id: null } },
  { name: "overtime_assign_policy", args: { p_employee_ids: [person, policy], p_policy_id: policy } },
  { name: "overtime_create_records", args: { p_employee_ids: [person], p_work_date: "2026-12-01", p_hours: 1 } },
  { name: "overtime_edit_record", args: { p_entry_id: person, p_work_date: "2026-12-01", p_hours: 2 } },
  { name: "overtime_cancel_record", args: { p_entry_id: person } },
];

async function checkRefresh(state: ReturnType<typeof setup>) {
  await waitFor(() => expect(state.query.result.current.data).toBe(2));
  expect(state.cache.getQueryState(state.report)?.isInvalidated).toBe(true);
  const refreshed = await state.cache.fetchQuery({ queryKey: state.report, queryFn: async () => revision, staleTime: Infinity });
  expect(refreshed).toBe(2);
  expect(state.cache.getQueryData(state.unrelated)).toBe("unchanged");
}

describe("report cache integration", () => {
  it.each(leaveCommands.filter((command) => command.name !== "leave_policy_save"))("refreshes active and inactive reporting after $name", async (command) => {
    const state = setup();
    const mutation = renderHook(() => useLeaveMutation(), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    await act(async () => { expect(await mutation.result.current.submit(command)).toBe(true); });
    await checkRefresh(state);
    state.cache.clear();
  });
  it.each(leaveCommands.filter((command) => command.name === "leave_policy_save"))(
    "leaves reporting cached after $name because historical entitlements are unchanged", async (command) => {
      const state = setup();
      const mutation = renderHook(() => useLeaveMutation(), { wrapper: state.wrapper });
      await waitFor(() => expect(state.query.result.current.data).toBe(1));
      await act(async () => { expect(await mutation.result.current.submit(command)).toBe(true); });
      expect(state.query.result.current.data).toBe(1);
      expect(state.cache.getQueryState(state.report)?.isInvalidated).toBe(false);
      state.cache.clear();
    },
  );
  it.each(overtimeCommands)("refreshes active and inactive reporting after $name", async (command) => {
    const state = setup();
    const mutation = renderHook(() => useOvertimeMutation(), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    await act(async () => { expect(await mutation.result.current.submit(command)).toBe(true); });
    await checkRefresh(state);
    state.cache.clear();
  });
  it.each([undefined, person])("refreshes reporting after employee save %s", async (id) => {
    const state = setup();
    const mutation = renderHook(() => useSaveEmployee(id), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    await act(async () => { await mutation.result.current.mutateAsync({ employee_code: "000TEST", full_name: "موظف اصطناعي", job_title: null }); });
    await checkRefresh(state);
    state.cache.clear();
  });
  it("keeps reporting unchanged when an atomic command fails", async () => {
    const state = setup();
    const mutation = renderHook(() => useLeaveMutation(), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    failure = true;
    await act(async () => { expect(await mutation.result.current.submit(leaveCommands[3]!)).toBe(false); });
    expect(state.query.result.current.data).toBe(1);
    expect(state.cache.getQueryState(state.report)?.isInvalidated).toBe(false);
    state.cache.clear();
  });
  it.each(["create", "deactivate", "reactivate"] as const)("refreshes reporting after account operation %s", async (action) => {
    const state = setup();
    const mutation = renderHook(() => useEmployeeAccount(person, 2026, "2026-12-01"), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    await act(async () => { await mutation.result.current.submit(action, "fixture-password"); });
    await checkRefresh(state);
    expect(mutation.result.current.operation?.phase).toBe("done");
    state.cache.clear();
  });
  it("refreshes reporting after a partially completed account operation", async () => {
    const state = setup();
    const mutation = renderHook(() => useEmployeeAccount(person, 2026, "2026-12-01"), { wrapper: state.wrapper });
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    vi.mocked(changeEmployeeAccount).mockImplementationOnce(async () => {
      revision++;
      throw new AccountRequestError(502, "portal_access_disabled_auth_ban_pending_retry");
    });
    await act(async () => { await mutation.result.current.submit("deactivate", ""); });
    await checkRefresh(state);
    const operation = mutation.result.current.operation;
    expect(operation?.phase).toBe("done");
    if (operation?.phase === "done") expect(operation.outcome.kind).toBe("error");
    state.cache.clear();
  });
  it.each(["employees", "leave", "overtime"] as const)("refreshes reporting after %s import or cancellation", async (type) => {
    const state = setup();
    await waitFor(() => expect(state.query.result.current.data).toBe(1));
    revision = 2;
    await act(async () => { await refreshImportData(state.cache, "fixture-hr", type); });
    await checkRefresh(state);
    state.cache.clear();
  });
});
