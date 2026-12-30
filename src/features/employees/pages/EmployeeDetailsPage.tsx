import { lazy, Suspense, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import {
  LeaveBalance, MetricList, monthStart, OvertimeTotalsView, PeriodFilter, reportingPeriod, sectionHeading, summarySurface,
} from "@/features/employee/reporting";
import { accountActions, cleanupRequiredMessage } from "@/features/employees/account-feedback";
import { AccountActionDialog } from "@/features/employees/components/AccountActionDialog";
import { EmployeeFormDialog } from "@/features/employees/components/EmployeeFormDialog";
import { AccountStatus, EmployeeStatus } from "@/features/employees/components/EmployeeStatus";
import { useEmployeeAccount } from "@/features/employees/hooks/useEmployeeAccount";
import { useEmployeeDetails } from "@/features/employees/hooks/useHREmployeeQueries";
import type { AccountIntent, EmployeeChoice, EmployeeMaster } from "@/features/employees/types";
import { employeeUuid } from "@/features/employees/validation";
import type { EntitlementTarget } from "@/features/leave/components/LeaveEntitlementForm";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { LoadingSkeleton } from "@/shared/components/display/LoadingSkeleton";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { formatAmount } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";

const LeaveEntitlementForm = lazy(() => import("@/features/leave/components/LeaveEntitlementForm"));
const OvertimeAssignmentForm = lazy(() => import("@/features/overtime/components/OvertimeAssignmentForm"));

export default function EmployeeDetailsPage() {
  const { id = "" } = useParams();
  const state: unknown = useLocation().state;
  const directorySearch = state && typeof state === "object" && "directorySearch" in state
    && typeof state.directorySearch === "string" && state.directorySearch.startsWith("?") ? state.directorySearch : "";
  const reportSearch = state && typeof state === "object" && "reportSearch" in state
    && typeof state.reportSearch === "string" && (state.reportSearch === "" || state.reportSearch.startsWith("?")) ? state.reportSearch : null;
  return (
    <>
      <PageHeader title="تفاصيل الموظف" actions={
        <Link className="ui-button" data-variant="secondary"
          to={{ pathname: reportSearch === null ? "/hr/employees" : "/hr/reports", search: reportSearch ?? directorySearch }}>
          {reportSearch === null ? "العودة إلى الموظفين" : "العودة إلى التقرير"}
        </Link>
      } />
      {employeeUuid.test(id)
        ? <EmployeeDetails key={id} id={id.toLowerCase()} />
        : <FeedbackState kind="empty" title="لم يتم العثور على الموظف." />}
    </>
  );
}

function EmployeeDetails({ id }: { id: string }) {
  const { state: historyState } = useLocation();
  const [params, setParams] = useSearchParams();
  const { year, month } = reportingPeriod(params);
  const date = monthStart(year, month);
  const result = useEmployeeDetails(id, year, date);
  const { operation, submit, retryRefresh } = useEmployeeAccount(id, year, date);
  const [editing, setEditing] = useState<EmployeeMaster>();
  const [saved, setSaved] = useState(false);
  const [leaveAction, setLeaveAction] = useState<EntitlementTarget>();
  const [leaveSaved, setLeaveSaved] = useState(false);
  const [overtimeEmployee, setOvertimeEmployee] = useState<EmployeeChoice>();
  const [overtimeSaved, setOvertimeSaved] = useState(false);
  const [confirmation, setConfirmation] = useState<{ intent: AccountIntent; employeeName: string; trigger: HTMLElement }>();
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const outcome = operation && operation.phase !== "submitting" ? operation.outcome : undefined;
  const blocked = Boolean(operation && operation.phase !== "done");
  const readFailed = operation?.phase === "refresh_failed";

  return (
    <>
      {saved && <FeedbackState kind="success" title="تم تحديث بيانات الموظف." />}
      {outcome && <FeedbackState kind={outcome.kind} title={outcome.message} />}
      {outcome?.cleanupRequired && outcome.message !== cleanupRequiredMessage &&
        <FeedbackState kind="error" title={cleanupRequiredMessage} />}
      {operation?.phase === "refreshing" && <FeedbackState kind="loading" title="جارٍ تحديث حالة الحساب…" />}
      {readFailed && <FeedbackState kind="error" title="تعذّر تحديث حالة الموظف وحسابه."
        description="حدّث الحالة قبل تنفيذ أي إجراء آخر على الحساب."
        action={<Button variant="secondary" onClick={() => void retryRefresh()}>تحديث حالة الحساب</Button>} />}
      <QueryContent result={result}>{(row) => {
        if (!row) return <FeedbackState kind="empty" title="لم يتم العثور على الموظف." />;

        const employeeChoice = { id, employee_code: row.employee_code, full_name: row.full_name, is_active: row.is_active };
        const leaveScope = new URLSearchParams({ employee: id, year: String(year) });
        const overtimeScope = new URLSearchParams({ employee: id, year: String(year), month: String(month) });
        const intents: AccountIntent[] = [];
        if (row.is_active) {
          if (row.has_employee_profile) intents.push("reset_password");
          else if (!outcome?.cleanupRequired) intents.push("create");
          intents.push("deactivate");
        } else {
          if (outcome?.mayNeedBan && row.has_employee_profile) intents.push("finish_deactivation");
          intents.push("reactivate");
        }

        return (
          <>
            <div className="grid gap-4 xl:grid-cols-2">
              <section className={summarySurface} aria-labelledby="employee-master-heading">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 id="employee-master-heading" className={sectionHeading}>البيانات الوظيفية</h2>
                  <Button variant="secondary" onClick={() => setEditing({
                    id, employee_code: row.employee_code, full_name: row.full_name, job_title: row.job_title,
                  })}>تعديل البيانات</Button>
                </div>
                <MetricList className="sm:grid-cols-2" items={[
                  { label: "كود الموظف", value: <bdi dir="ltr">{row.employee_code}</bdi> },
                  { label: "الاسم الكامل", value: row.full_name },
                  { label: "المسمى الوظيفي", value: row.job_title ?? "غير محدد" },
                  { label: "حالة الموظف", value: <EmployeeStatus active={row.is_active} /> },
                ]} />
              </section>
              <section className={summarySurface} aria-labelledby="employee-account-heading">
                <h2 id="employee-account-heading" tabIndex={-1} ref={accountHeading} className={sectionHeading}>حساب الدخول</h2>
                <MetricList className="mt-4 sm:grid-cols-2" items={[
                  { label: "توفر حساب الدخول", value: row.has_employee_profile ? "يوجد حساب مرتبط" : "لا يوجد حساب مرتبط" },
                  { label: "حالة حساب الدخول", value: <AccountStatus linked={row.has_employee_profile} active={row.employee_profile_is_active} /> },
                ]} />
                <div className="mt-5 flex flex-wrap gap-2">
                  {intents.map((intent) => (
                    <Button key={intent} variant="secondary" disabled={blocked} onClick={(event) => {
                      setConfirmation({ intent, employeeName: row.full_name, trigger: event.currentTarget });
                    }}>{accountActions[intent].label}</Button>
                  ))}
                </div>
              </section>
            </div>
            <PeriodFilter year={year} month={month} onApply={(nextYear, nextMonth) => {
              if (nextMonth !== undefined) setParams({ year: String(nextYear), month: String(nextMonth) }, { state: historyState });
            }} />
            <div className="grid gap-4 xl:grid-cols-2">
              <section className={summarySurface} aria-labelledby="employee-leave-heading">
                <h2 id="employee-leave-heading" className={`${sectionHeading} mb-4`}>رصيد الإجازات</h2>
                {row.has_leave_entitlement ? <LeaveBalance data={row} /> :
                  <FeedbackState kind="empty" title="لم يتم تحديد استحقاق الإجازات لهذه السنة." />}
                {leaveSaved && <div className="mt-4"><FeedbackState kind="success" title="تم حفظ استحقاق الإجازات." /></div>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {!row.has_leave_entitlement && row.is_active &&
                    <Button variant="secondary" onClick={() => {
                      setLeaveSaved(false);
                      setLeaveAction({ employees: [employeeChoice] });
                    }}>تعيين سياسة إجازات</Button>}
                  {row.has_leave_entitlement && row.leave_policy_id && row.carried_forward_days !== null && row.settled_days !== null &&
                    <Button variant="secondary" onClick={() => {
                      if (!row.leave_policy_id || row.carried_forward_days === null || row.settled_days === null) return;
                      setLeaveSaved(false);
                      setLeaveAction({ employees: [employeeChoice], snapshot: {
                        policy_id: row.leave_policy_id,
                        carried_forward_days: row.carried_forward_days,
                        settled_days: row.settled_days,
                      } });
                    }}>تعديل الرصيد المرحّل والتسويات</Button>}
                  {row.is_active && <Link className="ui-button" data-variant="secondary" to={`/hr/leave?${leaveScope}&section=new`}>تسجيل إجازة</Link>}
                  <Link className="ui-button" data-variant="secondary" to={`/hr/leave?${leaveScope}&section=history`}>عرض سجل الإجازات</Link>
                </div>
              </section>
              <section className={summarySurface} aria-labelledby="employee-overtime-heading">
                <h2 id="employee-overtime-heading" className={`${sectionHeading} mb-4`}>العمل الإضافي</h2>
                <p className="mb-4 text-sm">
                  السعر الحالي للساعة {row.has_active_overtime_policy && row.current_hourly_rate !== null
                    ? <strong>{formatAmount(row.current_hourly_rate)}</strong>
                    : <span className="text-warning">{row.has_active_overtime_policy
                      ? "لم يُحدد السعر." : "لا توجد سياسة عمل إضافي نشطة."}</span>}
                </p>
                <OvertimeTotalsView data={{
                  total_hours: row.month_overtime_hours,
                  total_overtime_amount: row.month_total_overtime_amount,
                  known_overtime_amount: row.month_known_overtime_amount,
                  unrated_hours: row.month_unrated_hours,
                  has_unrated_hours: row.month_has_unrated_hours,
                }} />
                {overtimeSaved && <div className="mt-4"><FeedbackState kind="success" title="تم تحديث تعيين سياسة العمل الإضافي." /></div>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {row.is_active && <>
                    <Button variant="secondary" onClick={() => {
                      setOvertimeSaved(false);
                      setOvertimeEmployee(employeeChoice);
                    }}>تعيين سياسة العمل الإضافي</Button>
                    {row.overtime_policy_id && <Link className="ui-button" data-variant="secondary"
                      to={`/hr/overtime?${overtimeScope}&section=assignments`}>تغيير سعر الساعة</Link>}
                    <Link className="ui-button" data-variant="secondary" to={`/hr/overtime?${overtimeScope}&section=new`}>تسجيل عمل إضافي</Link>
                  </>}
                  <Link className="ui-button" data-variant="secondary" to={`/hr/overtime?${overtimeScope}`}>عرض سجل العمل الإضافي</Link>
                </div>
              </section>
            </div>
          </>
        );
      }}</QueryContent>
      {editing && <EmployeeFormDialog employee={editing} onClose={() => setEditing(undefined)} onSaved={() => {
        setSaved(true);
        setEditing(undefined);
      }} />}
      {leaveAction && <Suspense fallback={<LoadingSkeleton />}>
        <LeaveEntitlementForm key={year} target={leaveAction} year={year} onClose={() => setLeaveAction(undefined)} onSaved={() => {
          setLeaveAction(undefined);
          setLeaveSaved(true);
        }} />
      </Suspense>}
      {overtimeEmployee && <Suspense fallback={<LoadingSkeleton />}>
        <OvertimeAssignmentForm employee={overtimeEmployee} onClose={() => setOvertimeEmployee(undefined)} onSaved={() => {
          setOvertimeEmployee(undefined);
          setOvertimeSaved(true);
        }} />
      </Suspense>}
      {confirmation && <AccountActionDialog {...confirmation} onConfirm={(password) => submit(confirmation.intent, password)}
        onClose={() => setConfirmation(undefined)}
        restoreFocus={() => {
          if (confirmation.trigger.isConnected) confirmation.trigger.focus();
          else (accountHeading.current ?? document.querySelector<HTMLElement>("main h1"))?.focus();
        }} />}
    </>
  );
}
