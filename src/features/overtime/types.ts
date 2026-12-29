import type { Database } from "@/shared/types/database";

type Functions = Database["public"]["Functions"];
type OvertimeFunction = Extract<keyof Functions, `overtime_${string}`>;

export type OvertimePolicy = Database["public"]["Tables"]["overtime_policies"]["Row"];
export type OvertimeCommand = { [Name in OvertimeFunction]: { name: Name; args: Functions[Name]["Args"] } }[OvertimeFunction];

export type AssignmentFilters = {
  activeOnly?: boolean;
  employeeId: string | null;
  search: string;
  policyId: string | null;
  assignment: "all" | "active" | "missing";
};

export type OvertimeHistoryFilters = {
  annual?: boolean;
  employeeId: string | null;
  search: string;
  policyId: string | null;
  year: number;
  month: number;
  date: string | null;
  status: "all" | "active" | "cancelled";
  source: "all" | "manual" | "excel";
  missingRate: boolean;
};
