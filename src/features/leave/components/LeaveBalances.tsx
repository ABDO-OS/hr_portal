import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useHRActor } from "@/features/employees/hooks/useHREmployeeQueries";
import type { EmployeeChoice } from "@/features/employees/types";
import type { EmployeeBalance } from "@/features/leave/api/leave-api";
import { LeaveBalanceDetails } from "@/features/leave/components/LeaveBalanceDetails";
import LeaveEntitlementForm, { type EntitlementTarget } from "@/features/leave/components/LeaveEntitlementForm";
import { assignmentCandidatesQuery, useLeaveBalances } from "@/features/leave/hooks/useHRLeave";
import type { BalanceFilters } from "@/features/leave/types";
import { leaveBatchLimit } from "@/features/leave/validation";
import { ActionMenu } from "@/shared/components/actions/ActionMenu";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { Pagination } from "@/shared/components/display/Pagination";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

function eligible(row: EmployeeBalance) {
  return row.is_active && !row.snapshot.length;
}

export function LeaveBalances({ filters, page, onPage }: { filters: BalanceFilters; page: number; onPage: (page: number) => void }) {
  const result = useLeaveBalances(filters, page);
  const actor = useHRActor();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<EmployeeChoice[]>([]);
  const [target, setTarget] = useState<EntitlementTarget>();
  const [details, setDetails] = useState<EmployeeBalance>();
  const [notice, setNotice] = useState("");
  const [selectionError, setSelectionError] = useState("");
  const [selecting, setSelecting] = useState(false);
  const selectingRef = useRef(false);
  const selectedIds = new Set(selected.map(({ id }) => id));
  const eligibleFilter = filters.entitlement !== "assigned" && !filters.policyId && !filters.overdrawn;

  function addChoices(choices: readonly EmployeeChoice[]) {
    const combined = new Map(selected.map((employee) => [employee.id, employee]));
    for (const employee of choices) combined.set(employee.id, employee);
    if (combined.size > leaveBatchLimit) {
      setSelectionError("يتجاوز الاختيار ٥٠٠ موظف. ضيّق البحث أو أزل بعض الموظفين.");
      return;
    }
    setSelectionError("");
    setSelected([...combined.values()]);
  }

  async function selectAllMatching() {
    if (!actor || selectingRef.current) return;
    selectingRef.current = true;
    setSelecting(true);
    setSelectionError("");
    try {
      const candidates = await queryClient.fetchQuery(assignmentCandidatesQuery(actor, filters));
      if (candidates.tooMany) setSelectionError("يوجد أكثر من ٥٠٠ موظف مطابق بلا استحقاق. ضيّق البحث ثم أعد الاختيار.");
      else if (!candidates.rows.length) setSelectionError("لا يوجد موظفون نشطون مطابقون بلا استحقاق.");
      else addChoices(candidates.rows);
    } catch {
      setSelectionError("تعذّر تحميل الموظفين المطابقين. أعد المحاولة.");
    } finally {
      selectingRef.current = false;
      setSelecting(false);
    }
  }

  const columns: DataColumn<EmployeeBalance>[] = [
    { id: "choice", label: "اختيار", cell: (row) => eligible(row) ? (
      <label className="inline-flex min-h-11 min-w-11 items-center justify-center">
        <input className="size-4 accent-primary" type="checkbox" aria-label={`اختيار ${row.full_name}`}
          checked={selectedIds.has(row.id)} disabled={selecting} onChange={(event) => {
            if (event.target.checked) addChoices([row]);
            else { setSelected(selected.filter(({ id }) => id !== row.id)); setSelectionError(""); }
          }} />
      </label>
    ) : <span className="text-sm text-muted-foreground">—</span> },
    { id: "employee", label: "الموظف", cell: (row) => (
      <div className="grid gap-1">
        <strong className="wrap-anywhere">{row.full_name}</strong>
        <span className="text-sm text-muted-foreground"><bdi dir="ltr">{row.employee_code}</bdi>{!row.is_active && " · غير نشط"}</span>
      </div>
    ) },
    { id: "policy", label: "السياسة المعيّنة", cell: (row) => row.snapshot[0]?.policy?.name ?? "لم يُعيّن استحقاق" },
    { id: "entitled", label: "الاستحقاق السنوي", cell: (row) => formatNumber(row.balance[0]?.entitled_days) },
    { id: "remaining", label: "الأيام المتبقية", cell: (row) => {
      const balance = row.balance[0];
      return balance ? <strong className={balance.is_overdrawn ? "text-destructive" : undefined}>
        <bdi>{formatNumber(balance.remaining_days)}</bdi>
      </strong> : "لم يتم تحديد الرصيد";
    } },
  ];

  return (
    <>
      {notice && <FeedbackState kind="success" title={notice} />}
      {selectionError && <FeedbackState kind="error" title={selectionError} />}
      <QueryContent result={result}>{({ rows, hasNext }) => (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm font-semibold">المحددون {formatNumber(selected.length)} من {formatNumber(leaveBatchLimit)}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={selecting || !rows.some((row) => eligible(row) && !selectedIds.has(row.id))}
                onClick={() => addChoices(rows.filter(eligible))}>اختيار المؤهلين في هذه الصفحة</Button>
              <Button variant="secondary" disabled={!eligibleFilter} isLoading={selecting}
                onClick={() => void selectAllMatching()}>اختيار كل المؤهلين المطابقين</Button>
              {selected.length > 0 && (
                <>
                  <Button variant="secondary" disabled={selecting} onClick={() => { setSelected([]); setSelectionError(""); }}>مسح الاختيار</Button>
                  <Button disabled={selecting} onClick={() => { setNotice(""); setTarget({ employees: selected }); }}>تعيين للمحددين</Button>
                </>
              )}
            </div>
          </div>
          <DataTable caption="أرصدة الإجازات السنوية" columns={columns} rows={rows} rowKey={(row) => row.id} mobileCards
            emptyMessage="لا توجد أرصدة مطابقة للمرشحات."
            rowActions={(row) => (
              <ActionMenu label={`إجراءات إجازات ${row.full_name}`}>{(close) => (
                <>
                  {row.balance.length > 0 && <Button variant="ghost" onClick={() => { close(); setDetails(row); }}>تفاصيل الرصيد</Button>}
                  {row.snapshot[0] && <Button variant="ghost" onClick={() => {
                    close();
                    setNotice("");
                    setTarget({ employees: [row], snapshot: row.snapshot[0] });
                  }}>تعديل الاستحقاق</Button>}
                  {eligible(row) && <Button variant="ghost" onClick={() => {
                    close();
                    setNotice("");
                    setTarget({ employees: [row] });
                  }}>تعيين سياسة إجازات</Button>}
                  {!row.snapshot.length && !row.is_active && <p className="text-sm">التعيين متاح للموظفين النشطين.</p>}
                </>
              )}</ActionMenu>
            )} />
          <Pagination page={page} hasNext={hasNext} onPage={onPage} label="صفحات الأرصدة" />
        </>
      )}</QueryContent>
      {details && <LeaveBalanceDetails employee={details} year={filters.year} onClose={() => setDetails(undefined)} />}
      {target && <LeaveEntitlementForm target={target} year={filters.year} onClose={() => setTarget(undefined)} onSaved={() => {
        const assigned = new Set(target.employees.map(({ id }) => id));
        setSelected((current) => current.filter(({ id }) => !assigned.has(id)));
        setTarget(undefined);
        setNotice("تم حفظ استحقاق الإجازات.");
      }} />}
    </>
  );
}
