import { DataRequestError } from "@/shared/lib/data-request-error";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  readDashboard, readEmployee, readLeaveBalance, readLeaveHistory, readLeaveUsage,
  readMonthlyOvertime, readOvertimeHistory, readYearlyOvertime, type EmployeeActor,
} from "@/features/employee/api/employee-api";
import type { LeaveFilters } from "@/features/employee/leave-types";

function useEmployeeQuery<T>(
  key: readonly (string | number | null)[],
  request: (actor: EmployeeActor, signal: AbortSignal) => Promise<T>,
  enabled = true,
) {
  const { state } = useAuth();
  const actor = state.status === "authorized" && state.profile.role === "employee" ? state.profile : null;

  return useQuery({
    queryKey: ["employee", actor?.userId, actor?.employeeId, ...key],
    queryFn: actor && enabled ? ({ signal }) => request(actor, signal) : skipToken,
    staleTime: 60_000,
    retry: (failureCount, error) => failureCount < 1 && error instanceof DataRequestError && error.kind === "temporary",
  });
}

export function useDashboard(year: number, month: number) {
  return useEmployeeQuery(["dashboard", year, month], (actor, signal) => readDashboard(actor, year, month, signal));
}

export function useEmployeeProfile() {
  return useEmployeeQuery(["profile"], readEmployee);
}

export function useLeaveBalance(year: number) {
  return useEmployeeQuery(["leave-balance", year], (actor, signal) => readLeaveBalance(actor, year, signal));
}

export function useLeaveHistory(filters: LeaveFilters, page: number) {
  return useEmployeeQuery(["leave-history", filters.year, filters.type, filters.period, page],
    (actor, signal) => readLeaveHistory(actor, filters, page, signal));
}

export function useLeaveUsage(filters: LeaveFilters, enabled: boolean) {
  return useEmployeeQuery(["leave-usage", filters.year, filters.type, filters.period],
    (actor, signal) => readLeaveUsage(actor, filters, signal), enabled);
}

export function useMonthlyOvertime(year: number, month: number) {
  return useEmployeeQuery(["overtime-month", year, month], (actor, signal) => readMonthlyOvertime(actor, year, month, signal));
}

export function useYearlyOvertime(year: number) {
  return useEmployeeQuery(["overtime-year", year], (actor, signal) => readYearlyOvertime(actor, year, signal));
}

export function useOvertimeHistory(year: number, month: number, page: number) {
  return useEmployeeQuery(["overtime-history", year, month, page],
    (actor, signal) => readOvertimeHistory(actor, year, month, page, signal));
}
