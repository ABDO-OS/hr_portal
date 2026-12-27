import { useSearchParams } from "react-router";
import { isLeaveType } from "@/features/employee/leave-types";
import { reportingPeriod } from "@/features/employee/reporting";
import { validMonth } from "@/features/employee/period";
import { employeeUuid } from "@/features/employees/validation";
import type { BalanceFilters, HistoryFilters } from "@/features/leave/types";

function pageNumber(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 1_000_000 ? page : 1;
}

function uuid(value: string | null) {
  return value && employeeUuid.test(value) ? value.toLowerCase() : null;
}

export function useLeaveWorkspaceFilters() {
  const [params, setParams] = useSearchParams();
  const sectionName = params.get("section");
  const section = sectionName === "history" || sectionName === "new" ? sectionName : "balances";
  const search = (params.get("q") ?? "").trim().slice(0, 160);
  const { year } = reportingPeriod(params);
  const employeeId = uuid(params.get("employee"));
  const entitlement = params.get("entitlement");
  const status = params.get("status");
  const source = params.get("source");
  const period = params.get("period");
  const type = params.get("type") ?? "";
  const balances: BalanceFilters = {
    year, search, employeeId,
    entitlement: entitlement === "assigned" || entitlement === "missing" ? entitlement : "all",
    policyId: entitlement === "missing" ? null : uuid(params.get("policy")),
    overdrawn: entitlement !== "missing" && params.get("overdrawn") === "yes",
  };
  const history: HistoryFilters = {
    year, search, employeeId,
    status: status === "active" || status === "cancelled" ? status : "all",
    source: source === "manual" || source === "excel" ? source : "all",
    type: isLeaveType(type) ? type : null,
    period: period === "year" ? "year" : validMonth(Number(period)) ? Number(period) : "all",
  };

  function urlWith(changes: Record<string, string | number | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "" || value === "all") next.delete(key);
      else next.set(key, String(value));
    }
    return next;
  }

  function setFilters(changes: Record<string, string | number | null>) {
    const resetBoth = ["q", "year", "employee"].some((key) => Object.hasOwn(changes, key));
    const reset: Record<string, null> = resetBoth ? { balancePage: null, historyPage: null }
      : section === "history" ? { historyPage: null } : { balancePage: null };
    setParams(urlWith({ ...reset, ...changes }));
  }

  return {
    section, balances, history, employeeId, year, search,
    balancePage: pageNumber(params.get("balancePage")),
    historyPage: pageNumber(params.get("historyPage")),
    setFilters,
    urlWith,
  };
}
