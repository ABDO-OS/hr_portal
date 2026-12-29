import { reportingKey } from "@/features/reports/keys";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { accountActions, accountFailure, type AccountOutcome } from "@/features/employees/account-feedback";
import { changeEmployeeAccount } from "@/features/employees/api/account-api";
import { employeeDetailsQuery, hrEmployeeKeys, useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import type { AccountChange, AccountIntent } from "@/features/employees/types";

type AccountOperation =
  | { phase: "submitting" }
  | { phase: "refreshing" | "refresh_failed" | "done"; outcome: AccountOutcome };

export function useEmployeeAccount(id: string, year: number, month: string) {
  const actor = useHRActor();
  const queryClient = useQueryClient();
  const key = hrEmployeeKeys.operation(actor, id);
  const operation = useQuery<AccountOperation>({ queryKey: key, queryFn: skipToken, gcTime: Infinity }).data;

  async function refresh(outcome: AccountOutcome) {
    const marker = queryClient.setQueryData<AccountOperation>(key, { phase: "refreshing", outcome });
    const detailKey = hrEmployeeKeys.details(actor, id);
    try {
      await queryClient.cancelQueries({ queryKey: detailKey });
      if (queryClient.getQueryData(key) !== marker) return;
      const detailsRefresh = queryClient.invalidateQueries({ queryKey: detailKey });
      const reviewed = queryClient.fetchQuery(employeeDetailsQuery(actor, id, year, month));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: reportingKey(actor) }),
        detailsRefresh,
        reviewed,
        queryClient.invalidateQueries({ queryKey: hrEmployeeKeys.directory(actor) }),
      ]);
      if (queryClient.getQueryData(key) === marker) {
        queryClient.setQueryData<AccountOperation>(key, { phase: "done", outcome });
      }
    } catch {
      if (queryClient.getQueryData(key) === marker) {
        queryClient.setQueryData<AccountOperation>(key, { phase: "refresh_failed", outcome });
      }
    }
  }

  async function submit(intent: AccountIntent, password: string) {
    const current = queryClient.getQueryData<AccountOperation>(key);
    if (!actor || (current && current.phase !== "done")) return;
    if (current?.phase === "done" && current.outcome.cleanupRequired && intent === "create") return;

    const marker = queryClient.setQueryData<AccountOperation>(key, { phase: "submitting" });
    const change: AccountChange = intent === "create" || intent === "reset_password"
      ? { action: intent, employee_id: id, password }
      : { action: "set_active", employee_id: id, is_active: intent === "reactivate" };

    let outcome: AccountOutcome;
    try {
      // Keep credentials out of TanStack mutation variables and cached responses.
      await changeEmployeeAccount(change);
      outcome = { kind: "success", message: accountActions[intent].success };
    } catch (error) {
      outcome = accountFailure(intent, error);
    }
    if (current?.phase === "done" && current.outcome.cleanupRequired) outcome.cleanupRequired = true;
    if (queryClient.getQueryData(key) === marker) await refresh(outcome);
  }

  return {
    operation,
    submit,
    retryRefresh: () => operation?.phase === "refresh_failed" ? refresh(operation.outcome) : undefined,
  };
}
