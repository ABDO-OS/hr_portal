import { reportingKey } from "@/features/reports/keys";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { hrEmployeeKeys } from "@/features/employees/hooks/useHREmployeeQueries";
import { hrLeaveKeys } from "@/features/leave/hooks/useHRLeave";
import { overtimeKeys } from "@/features/overtime/hooks/useHROvertime";
import { readImportHistory, type HistoryFilters } from "@/features/imports/api/import-api";
import type { ImportType } from "@/features/imports/types";

export const importHistoryKey = (actor: string | undefined) => ["hr-import-history", actor] as const;
export const importRequestKey = (actor: string | undefined) => ["hr-import-confirmation", actor] as const;
export type ImportRequest = { type: ImportType; phase: "pending" | "uncertain" };

export const initialHistory: HistoryFilters = { page: 1, day: "", type: null };

export function historyQuery(actor: string, filters: HistoryFilters) {
  return queryOptions({ queryKey: [...importHistoryKey(actor), filters] as const,
    queryFn: ({ signal }) => readImportHistory(filters, signal) });
}

export async function refreshImportData(cache: QueryClient, actor: string, type: ImportType, throwOnError = false) {
  const keys = [
    reportingKey(actor),
    importHistoryKey(actor),
    [...hrEmployeeKeys.root(actor), "details"],
    ...(type === "employees" ? [hrEmployeeKeys.directory(actor), hrLeaveKeys.balances(actor), overtimeKeys.assignments(actor)] : []),
    ...(type === "leave" ? [hrLeaveKeys.balances(actor), hrLeaveKeys.records(actor)] : []),
    ...(type === "overtime" ? [overtimeKeys.records(actor), overtimeKeys.summaries(actor)] : []),
  ];
  await Promise.all(keys.map((queryKey) => cache.invalidateQueries({ queryKey }, { throwOnError })));
}
