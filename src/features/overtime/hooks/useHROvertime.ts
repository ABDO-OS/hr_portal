import { reportingKey } from "@/features/reports/keys";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { hrEmployeeKeys, useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { performOvertimeCommand, readAssignments, readOvertimePolicies, readOvertimeRecords, readOvertimeSummaries, readReviewEmployees } from "@/features/overtime/api/overtime-api";
import type { AssignmentFilters, OvertimeCommand, OvertimeHistoryFilters } from "@/features/overtime/types";
import { DataRequestError } from "@/shared/lib/data-request-error";

const root = (actor: string | undefined) => ["hr-overtime", actor] as const;
export const overtimeKeys = {
  policies: (actor: string | undefined) => [...root(actor), "policies"] as const,
  assignments: (actor: string | undefined) => [...root(actor), "assignments"] as const,
  records: (actor: string | undefined) => [...root(actor), "records"] as const,
  summaries: (actor: string | undefined) => [...root(actor), "summaries"] as const,
};

export function useOvertimePolicies() {
  const actor = useHRActor();
  return useQuery({ queryKey: overtimeKeys.policies(actor), staleTime: 60_000,
    queryFn: actor ? ({ signal }) => readOvertimePolicies(signal) : skipToken });
}

export function useOvertimeAssignments(filters: AssignmentFilters, page: number) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...overtimeKeys.assignments(actor), filters, page],
    queryFn: actor ? ({ signal }) => readAssignments(filters, page, signal) : skipToken });
}

export function useOvertimeReview(ids: string[], enabled: boolean) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...overtimeKeys.assignments(actor), "review", ids],
    queryFn: actor && enabled ? ({ signal }) => readReviewEmployees(ids, signal) : skipToken, refetchOnMount: "always" });
}

export function useOvertimeRecords(filters: OvertimeHistoryFilters, page: number) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...overtimeKeys.records(actor), filters, page],
    queryFn: actor ? ({ signal }) => readOvertimeRecords(filters, page, signal) : skipToken });
}

export function useOvertimeSummaries(id: string | null, year: number, month: number) {
  const actor = useHRActor();
  return useQuery({ queryKey: [...overtimeKeys.summaries(actor), id, year, month],
    queryFn: actor && id ? ({ signal }) => readOvertimeSummaries(id, year, month, signal) : skipToken });
}

export function useOvertimeMutation() {
  const actor = useHRActor();
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const mutation = useMutation({
    retry: false,
    mutationFn: (command: OvertimeCommand) => {
      if (!actor) throw new DataRequestError("denied");
      return performOvertimeCommand(command);
    },
    onSuccess: async (_, { name }) => {
      const policy = name === "overtime_policy_save";
      const assignment = name === "overtime_assign_policy";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: reportingKey(actor) }),
        policy && queryClient.invalidateQueries({ queryKey: overtimeKeys.policies(actor) }),
        (policy || assignment) && queryClient.invalidateQueries({ queryKey: overtimeKeys.assignments(actor) }),
        !policy && !assignment && queryClient.invalidateQueries({ queryKey: overtimeKeys.records(actor) }),
        !policy && !assignment && queryClient.invalidateQueries({ queryKey: overtimeKeys.summaries(actor) }),
        queryClient.invalidateQueries({ queryKey: [...hrEmployeeKeys.root(actor), "details"] }),
      ]);
    },
  });

  async function submit(command: OvertimeCommand) {
    if (busy.current) return false;
    busy.current = true;
    try {
      await mutation.mutateAsync(command);
      return true;
    } catch {
      // The initiating form renders the translated error.
      return false;
    } finally {
      busy.current = false;
    }
  }

  return { ...mutation, submit };
}
