import { skipToken, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { reportingPeriod } from "@/features/employee/period";
import { useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { employeeUuid } from "@/features/employees/validation";
import { readDashboard, readReport, type ReportFilters } from "./api";
import { reportingKey } from "./keys";

export function useReportingFilters() {
  const [params, setParams] = useSearchParams();
  function choice(key: string, allowed: string[], fallback = "all") {
    const value = params.get(key);
    return value && allowed.includes(value) ? value : fallback;
  }
  const report = params.get("report");
  const page = Number(params.get("page"));
  const policy = params.get("policyId") ?? "";
  const filters: ReportFilters = {
    ...reportingPeriod(params), kind: report === "leave" || report === "overtime" ? report : "employees",
    status: choice("status", ["all", "inactive", "active"], "active"), search: (params.get("q") ?? "").trim().slice(0,160),
    annual: params.get("mode") === "year", account: choice("account", ["linked","missing","inactive"]),
    entitlement: choice("entitlement", ["assigned","missing"]), policy: choice("policy", ["assigned","missing"]),
    balance: choice("balance", ["overdrawn","zero"]), activity: choice("activity", ["recorded","unrated"]),
    policyId: employeeUuid.test(policy) ? policy : "", page: Number.isSafeInteger(page) && page > 0 && page <= 1000000 ? page : 1,
  };
  function update(changes: Record<string,string | number>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value === "") next.delete(key);
      else next.set(key, String(value));
    }
    setParams(next);
  }
  return { filters, update, reset: () => setParams(report ? { report: filters.kind } : {}) };
}

export function useDashboard(year: number, month: number, inactive: boolean) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...reportingKey(actor), "dashboard", year, month, inactive],
    queryFn: actor ? ({signal}) => readDashboard(year, month, inactive, signal) : skipToken });
}
export function useReport(filters: ReportFilters) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...reportingKey(actor), "rows", filters],
    queryFn: actor ? ({signal}) => readReport(filters, signal) : skipToken });
}
