export type DirectoryFilters = {
  search: string;
  status: "all" | "active" | "inactive";
  account: "all" | "linked" | "unlinked";
  sort: "full_name" | "employee_code";
  ascending: boolean;
  page: number;
};

export type EmployeeMaster = {
  id: string;
  employee_code: string;
  full_name: string;
  job_title: string | null;
};

export type EmployeeChoice = Pick<EmployeeMaster, "id" | "employee_code" | "full_name"> & { is_active: boolean };

export type AccountChange =
  | { action: "create" | "reset_password"; employee_id: string; password: string }
  | { action: "set_active"; employee_id: string; is_active: boolean };

export type AccountIntent = "create" | "reset_password" | "deactivate" | "reactivate" | "finish_deactivation";
