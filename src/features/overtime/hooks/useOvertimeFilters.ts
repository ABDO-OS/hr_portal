import { useSearchParams } from "react-router";
import { reportingPeriod } from "@/features/employee/reporting";
import { employeeUuid } from "@/features/employees/validation";
import type { AssignmentFilters, OvertimeHistoryFilters } from "@/features/overtime/types";
import { isDateOnly } from "@/shared/lib/input-validation";

function uuid(value: string | null) {
  return value && employeeUuid.test(value) ? value.toLowerCase() : null;
}

function page(value: string | null) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 1_000_000 ? number : 1;
}

export function useOvertimeFilters() {
  const [params, setParams] = useSearchParams();
  const value = params.get("section");
  const section = value === "summary" || value === "assignments" || value === "new" ? value : "history";
  const { year, month } = reportingPeriod(params);
  const employeeId = uuid(params.get("employee"));
  const status = params.get("status");
  const source = params.get("source");
  const date = params.get("date") ?? "";
  const assignment = params.get("assignment");
  const history: OvertimeHistoryFilters = {
    annual: params.get("range") === "year", employeeId, year, month, date: isDateOnly(date) ? date : null,
    search: (params.get("historyQ") ?? "").trim().slice(0, 160),
    policyId: uuid(params.get("historyPolicy")),
    status: status === "active" || status === "cancelled" ? status : "all",
    source: source === "manual" || source === "excel" ? source : "all",
    missingRate: params.get("missingRate") === "yes",
  };
  const assignments: AssignmentFilters = {
    activeOnly: params.get("employeeStatus") === "active",
    employeeId,
    search: (params.get("assignmentQ") ?? "").trim().slice(0, 160),
    policyId: uuid(params.get("assignmentPolicy")),
    assignment: assignment === "active" || assignment === "missing" ? assignment : "all",
  };

  function urlWith(changes: Record<string, string | number | null>) {
    const next = new URLSearchParams(params);
    for (const [key, val] of Object.entries(changes)) {
      if (val === null || val === "" || val === "all") next.delete(key);
      else next.set(key, String(val));
    }
    return next;
  }

  return {
    section, year, month, employeeId, history, assignments, urlWith,
    summaryId: params.has("summaryEmployee") ? uuid(params.get("summaryEmployee")) : employeeId,
    historyPage: page(params.get("historyPage")), assignmentPage: page(params.get("assignmentPage")),
    update: (changes: Record<string, string | number | null>) => setParams(urlWith(changes)),
  };
}
