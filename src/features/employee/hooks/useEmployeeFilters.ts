import { useSearchParams } from "react-router";
import { isLeaveType, type LeaveFilters } from "@/features/employee/leave-types";
import { reportingPeriod, validMonth } from "@/features/employee/period";

export function useEmployeeFilters() {
  const [params, setParams] = useSearchParams();
  const { year, month } = reportingPeriod(params);
  const periodValue = params.get("period");
  const reportingMonth = Number(periodValue);
  const typeValue = params.get("type") ?? "";
  const leaveFilters: LeaveFilters = {
    year,
    type: isLeaveType(typeValue) ? typeValue : null,
    period: periodValue === "year" ? "year" : validMonth(reportingMonth) ? reportingMonth : "all",
  };
  const requestedPage = Number(params.get("page"));
  const page = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000 ? requestedPage : 1;

  function setFilters(values: Record<string, string | number | null>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(values)) {
      if (value === null) next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() !== params.toString()) setParams(next);
  }

  return { year, month, page, leaveFilters, setFilters };
}
