import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/shared/lib/supabase";
import type { AccountChange } from "@/features/employees/types";

export class AccountRequestError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super("account_request_failed");
  }
}

export async function changeEmployeeAccount(body: AccountChange) {
  if (!supabase) throw new AccountRequestError(0);
  const { data, error } = await supabase.functions.invoke<unknown>("employee-account-admin", { body });

  if (error instanceof FunctionsHttpError) {
    const response: Response = error.context;
    const payload: unknown = await response.json().catch(() => null);
    const code = typeof payload === "object" && payload !== null
      && "error" in payload && typeof payload.error === "string" ? payload.error : undefined;
    throw new AccountRequestError(response.status, code);
  }
  if (error) throw new AccountRequestError(0);

  if (typeof data !== "object" || data === null || !("success" in data) || data.success !== true
    || !("employee_id" in data) || data.employee_id !== body.employee_id) {
    throw new AccountRequestError(0);
  }
}
