import type { LeaveType } from "@/features/employee/leave-types";
import type { Database } from "@/shared/types/database";

type Tables = Database["public"]["Tables"];
type Functions = Database["public"]["Functions"];
export type LeavePolicy = Tables["leave_policies"]["Row"];
export type LeaveBalanceRow = Database["public"]["Views"]["leave_balance_summary"]["Row"];
export type LeaveSnapshot = Pick<Tables["employee_leave_years"]["Row"], "policy_id" | "carried_forward_days" | "settled_days">;

export type BalanceFilters = {
  year: number;
  search: string;
  employeeId: string | null;
  entitlement: "all" | "assigned" | "missing";
  policyId: string | null;
  overdrawn: boolean;
};

export type HistoryFilters = {
  year: number;
  employeeId: string | null;
  search: string;
  type: LeaveType | null;
  status: "all" | "active" | "cancelled";
  source: "all" | "manual" | "excel";
  period: "all" | "year" | number;
};

export type LeaveCommand = {
  [Name in keyof Omit<Functions, "employee_dashboard_summary">]: { name: Name; args: Functions[Name]["Args"] };
}[keyof Omit<Functions, "employee_dashboard_summary">];
