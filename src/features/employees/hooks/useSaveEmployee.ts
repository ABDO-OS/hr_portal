import { reportingKey } from "@/features/reports/keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { insertEmployee, updateEmployee } from "@/features/employees/api/employees-api";
import { hrEmployeeKeys, useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import { DataRequestError } from "@/shared/lib/data-request-error";
import type { EmployeeInsert } from "@/shared/types/database";

export function useSaveEmployee(id?: string) {
  const actor = useHRActor();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (values: EmployeeInsert) => {
      if (!actor) throw new DataRequestError("denied");
      return id ? updateEmployee(id, values) : insertEmployee(values);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: reportingKey(actor) }),
        queryClient.invalidateQueries({ queryKey: hrEmployeeKeys.directory(actor) }),
        id && queryClient.invalidateQueries({ queryKey: hrEmployeeKeys.details(actor, id) }),
      ]);
    },
  });
}
