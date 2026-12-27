import { useSearchParams } from "react-router";
import type { DirectoryFilters } from "@/features/employees/types";

export function useEmployeeDirectoryFilters() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status");
  const account = params.get("account");
  const requestedPage = Number(params.get("page"));
  const filters: DirectoryFilters = {
    search: (params.get("q") ?? "").trim().slice(0, 160),
    status: status === "active" || status === "inactive" ? status : "all",
    account: account === "linked" || account === "unlinked" ? account : "all",
    sort: params.get("sort") === "employee_code" ? "employee_code" : "full_name",
    ascending: params.get("dir") !== "desc",
    page: Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000 ? requestedPage : 1,
  };

  function setFilter(key: "q" | "status" | "account" | "page", value: string) {
    const next = new URLSearchParams(params);
    if (key !== "page") next.delete("page");
    if (value && value !== "all") next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  function sortBy(sort: DirectoryFilters["sort"], ascending: boolean) {
    const next = new URLSearchParams(params);
    next.delete("page");
    next.set("sort", sort);
    next.set("dir", ascending ? "asc" : "desc");
    setParams(next);
  }

  return { filters, setFilter, sortBy, clear: () => setParams({}) };
}
