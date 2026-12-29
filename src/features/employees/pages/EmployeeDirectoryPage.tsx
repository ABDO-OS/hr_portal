import { useState } from "react";
import { Plus } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router";
import type { DirectoryEmployee } from "@/features/employees/api/employees-api";
import { DirectoryFiltersForm } from "@/features/employees/components/DirectoryFiltersForm";
import { EmployeeFormDialog } from "@/features/employees/components/EmployeeFormDialog";
import { AccountStatus, EmployeeStatus } from "@/features/employees/components/EmployeeStatus";
import { useEmployeeDirectoryFilters } from "@/features/employees/hooks/useEmployeeDirectoryFilters";
import { useEmployeeDirectory } from "@/features/employees/hooks/useHREmployeeQueries";
import { ActionMenu } from "@/shared/components/actions/ActionMenu";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { Button } from "@/shared/ui/Button";

export default function EmployeeDirectoryPage() {
  const filterControls = useEmployeeDirectoryFilters();
  const { filters, setFilter, sortBy } = filterControls;
  const result = useEmployeeDirectory(filters);
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const creating = params.get("action") === "new";
  const [editing, setForm] = useState<{ employee: DirectoryEmployee | null }>();
  const form = creating ? { employee: null } : editing;
  function closeForm() {
    setForm(undefined);
    if (creating) { const next = new URLSearchParams(params); next.delete("action"); setParams(next, { replace: true }); }
  }
  const [notice, setNotice] = useState<string>();
  const [searchReset, setSearchReset] = useState(0);
  const returnState = { directorySearch: search };

  const columns: DataColumn<DirectoryEmployee>[] = [
    { id: "employee_code", label: "كود الموظف", sortable: true, cell: (row) => <bdi dir="ltr">{row.employee_code}</bdi> },
    { id: "full_name", label: "الاسم الكامل", sortable: true, cell: (row) => (
      <Link className="font-bold text-primary underline-offset-4 hover:underline" to={row.id} state={returnState}>
        <bdi className="wrap-anywhere">{row.full_name}</bdi>
      </Link>
    ) },
    { id: "job_title", label: "المسمى الوظيفي", cell: (row) => row.job_title ?? "غير محدد" },
    { id: "is_active", label: "حالة الموظف", cell: (row) => <EmployeeStatus active={row.is_active} /> },
    { id: "account", label: "حالة حساب الدخول", cell: (row) => (
      <AccountStatus linked={Boolean(row.account)} active={row.account?.is_active ?? null} />
    ) },
  ];

  return (
    <>
      <PageHeader title="الموظفون" actions={<Button onClick={() => setForm({ employee: null })}>
        <Plus aria-hidden="true" /> إضافة موظف
      </Button>} />
      <DirectoryFiltersForm resetCount={searchReset} {...filterControls} clear={() => {
        setSearchReset((value) => value + 1);
        filterControls.clear();
      }} />
      {notice && <FeedbackState kind="success" title={notice} />}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          <DataTable caption="دليل الموظفين" columns={columns} rows={rows} rowKey={(row) => row.id}
            mobileCards emptyMessage="لا يوجد موظفون مطابقون."
            sorting={{ columnId: filters.sort, direction: filters.ascending ? "ascending" : "descending" }}
            onSort={(id) => {
              if (id === "full_name" || id === "employee_code") sortBy(id, id !== filters.sort || !filters.ascending);
            }}
            rowActions={(row) => (
              <ActionMenu label={`إجراءات ${row.full_name}`}>{(close) => (
                <>
                  <Link className="ui-button" data-variant="ghost" to={row.id} state={returnState} onClick={() => close()}>عرض التفاصيل</Link>
                  <Button variant="ghost" onClick={() => { close(); setForm({ employee: row }); }}>تعديل البيانات</Button>
                </>
              )}</ActionMenu>
            )} />
          <Pagination page={filters.page} hasNext={hasNext} onPage={(next) => setFilter("page", String(next))} label="صفحات الموظفين" />
        </>
      )}</QueryContent>
      {form && <EmployeeFormDialog employee={form.employee} onClose={closeForm} onSaved={() => {
        setNotice(form.employee ? "تم تحديث بيانات الموظف." : "تمت إضافة الموظف.");
        closeForm();
      }} />}
    </>
  );
}
