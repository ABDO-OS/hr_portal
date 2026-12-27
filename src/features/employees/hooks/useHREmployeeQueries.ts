import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { readDirectory, readEmployeeChoice, readEmployeeChoices, readEmployeeDetails } from "@/features/employees/api/employees-api";
import type { DirectoryFilters } from "@/features/employees/types";

export const hrEmployeeKeys = {
  root: (actor: string | undefined) => ["hr-employees", actor] as const,
  directory: (actor: string | undefined) => [...hrEmployeeKeys.root(actor), "directory"] as const,
  details: (actor: string | undefined, id: string) => [...hrEmployeeKeys.root(actor), "details", id] as const,
  operation: (actor: string | undefined, id: string) => [...hrEmployeeKeys.root(actor), "account-operation", id] as const,
};

export function useHRActor() {
  const { state } = useAuth();
  return state.status === "authorized" && state.profile.role === "hr" ? state.profile.userId : undefined;
}

export function useEmployeeDirectory(filters: DirectoryFilters) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrEmployeeKeys.directory(actor), filters],
    queryFn: actor ? ({ signal }) => readDirectory(filters, signal) : skipToken,
  });
}

export function employeeDetailsQuery(actor: string | undefined, id: string, year: number, month: string) {
  return queryOptions({
    queryKey: [...hrEmployeeKeys.details(actor, id), year, month],
    queryFn: actor ? ({ signal }: { signal: AbortSignal }) => readEmployeeDetails(id, year, month, signal) : skipToken,
  });
}

export function useEmployeeDetails(id: string, year: number, month: string) {
  return useQuery(employeeDetailsQuery(useHRActor(), id, year, month));
}

export function useEmployeeChoices(search: string, page: number, includeInactive = false) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrEmployeeKeys.directory(actor), "choices", search, page, includeInactive],
    queryFn: actor ? ({ signal }) => readEmployeeChoices(search, page, signal, includeInactive) : skipToken,
  });
}

export function useEmployeeChoice(id: string) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrEmployeeKeys.directory(actor), "choice", id],
    queryFn: actor && id ? ({ signal }) => readEmployeeChoice(id, signal) : skipToken,
  });
}
