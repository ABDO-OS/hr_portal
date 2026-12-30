import { reportingKey } from "@/features/reports/keys";
import { queryOptions, skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { hrEmployeeKeys, useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { performLeaveCommand, readAssignmentCandidates, readBalances, readHistory, readManualGroup, readPolicies, readUsage, type HistoryEntry } from "@/features/leave/api/leave-api";
import type { BalanceFilters, HistoryFilters, LeaveCommand } from "@/features/leave/types";
import { DataRequestError } from "@/shared/lib/data-request-error";

const root = (actor: string | undefined) => ["hr-leave", actor] as const;
export const hrLeaveKeys = {
  policies: (actor: string | undefined) => [...root(actor), "policies"] as const,
  balances: (actor: string | undefined) => [...root(actor), "balances"] as const,
  records: (actor: string | undefined) => [...root(actor), "records"] as const,
};

export function useLeavePolicies() {
  const actor = useHRActor();
  return useQuery({
    queryKey: hrLeaveKeys.policies(actor),
    queryFn: actor ? ({ signal }) => readPolicies(signal) : skipToken,
    staleTime: 60_000,
  });
}

export function useLeaveBalances(filters: BalanceFilters, page: number) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrLeaveKeys.balances(actor), filters, page],
    queryFn: actor ? ({ signal }) => readBalances(filters, page, signal) : skipToken,
  });
}

export function assignmentCandidatesQuery(actor: string, filters: BalanceFilters) {
  return queryOptions({
    queryKey: [...hrLeaveKeys.balances(actor), "candidates", filters],
    queryFn: ({ signal }) => readAssignmentCandidates(filters, signal),
  });
}

export function useLeaveHistory(filters: HistoryFilters, page: number) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrLeaveKeys.records(actor), "history", filters, page],
    queryFn: actor ? ({ signal }) => readHistory(filters, page, signal) : skipToken,
  });
}

export function useManualLeaveGroup(entry: HistoryEntry) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrLeaveKeys.records(actor), "group", entry.employee_id, entry.manual_group_id, entry.id, entry.is_cancelled],
    queryFn: actor && entry.source === "manual" ? ({ signal }) => readManualGroup(entry, signal) : skipToken,
    retry: false,
  });
}

export function useLeaveUsage(employeeId: string, year: number) {
  const actor = useHRActor();
  return useQuery({
    queryKey: [...hrLeaveKeys.records(actor), "usage", employeeId, year],
    queryFn: actor ? ({ signal }) => readUsage(employeeId, year, signal) : skipToken,
  });
}

export function useLeaveMutation() {
  const actor = useHRActor();
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const mutation = useMutation({
    retry: false,
    mutationFn: (command: LeaveCommand) => {
      if (!actor) throw new DataRequestError("denied");
      return performLeaveCommand(command);
    },
    onSuccess: async (_, command) => {
      const { name } = command;
      const changesRecords = name === "leave_create_records" || name === "leave_edit_record" || name === "leave_cancel_record";
      await Promise.all([
        name !== "leave_policy_save" && queryClient.invalidateQueries({ queryKey: reportingKey(actor) }),
        queryClient.invalidateQueries({ queryKey: hrLeaveKeys.balances(actor) }),
        name === "leave_policy_save" && queryClient.invalidateQueries({ queryKey: hrLeaveKeys.policies(actor) }),
        name !== "leave_policy_save" && queryClient.invalidateQueries({ queryKey: [...hrEmployeeKeys.root(actor), "details"] }),
        changesRecords && queryClient.invalidateQueries({ queryKey: hrLeaveKeys.records(actor) }),
      ]);
    },
  });

  async function submit(command: LeaveCommand) {
    if (submitting.current) return false;
    submitting.current = true;
    try {
      await mutation.mutateAsync(command);
      return true;
    } catch {
      // The form translates the captured error for this operation.
      return false;
    } finally {
      submitting.current = false;
    }
  }

  return { ...mutation, submit };
}
