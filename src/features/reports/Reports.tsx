import { useState } from "react";
import { Link, useLocation } from "react-router";
import { LeaveBalance, PeriodFilter, summarySurface } from "@/features/employee/reporting";
import { useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import { LeaveUsage } from "@/features/leave/components/LeaveBalanceDetails";
import { AccountStatus, EmployeeStatus } from "@/features/employees/components/EmployeeStatus";
import { DataTable, type DataColumn } from "@/shared/components/display/DataTable";
import { Pagination } from "@/shared/components/display/Pagination";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FormDialog } from "@/shared/components/actions/FormDialog";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { SearchField } from "@/shared/components/forms/SearchField";
import { Button } from "@/shared/ui/Button";
import { formatNumber } from "@/shared/lib/formatters";
import { useReport, useReportingFilters } from "./hooks";
import type { ReportFilters, ReportRow } from "./api";

const kinds = {employees:"تقرير الموظفين", leave:"تقرير أرصدة الإجازات", overtime:"تقرير العمل الإضافي"} as const;
const assignment = [["all","الكل"],["assigned","محددة"],["missing","غير محددة"]] as const;

function PolicyFilter({value,onChange}: {value:string;onChange:(v:string)=>void}) {
  const query = useLeavePolicies();
  return <QueryContent result={query}>{(rows) => <FieldSelect label="سياسة الإجازات" value={value || "all"}
    onChange={(v)=>onChange(v === "all" ? "" : v)} options={[{value:"all",label:"كل السياسات"},...rows.map(p=>({value:p.id,label:p.name}))]} />}</QueryContent>;
}

function columns(f: ReportFilters, inspect: (row:ReportRow)=>void, reportSearch: string): DataColumn<ReportRow>[] {
  const period = `year=${f.year}&month=${f.month}`;
  const identity: DataColumn<ReportRow>[] = [
    {id:"code",label:"كود الموظف",cell:r=><bdi dir="ltr">{r.employee_code}</bdi>},
    {id:"name",label:"اسم الموظف",cell:r=><Link className="text-link wrap-anywhere"
      to={`/hr/employees/${r.employee_id}?${period}`} state={{ reportSearch }}>{r.full_name}</Link>},
  ];
  if (f.kind === "employees") return [...identity,
    {id:"job",label:"المسمى الوظيفي",cell:r=>r.job_title ?? "غير محدد"},
    {id:"status",label:"حالة الموظف",cell:r=><EmployeeStatus active={r.is_active} />},
    {id:"account",label:"حساب الدخول",cell:r=><AccountStatus linked={r.has_employee_profile} active={r.employee_profile_is_active} />},
    {id:"leave",label:"رصيد الإجازات",cell:r=>r.has_leave_entitlement ? "محدد" : "غير محدد"},
    {id:"policy",label:"سياسة الإضافي",cell:r=>r.has_active_overtime_policy ? "سياسة نشطة" : "دون سياسة نشطة"},
  ];
  if (f.kind === "leave") return [...identity,
    {id:"entitled",label:"الاستحقاق السنوي",cell:r=>formatNumber(r.entitled_days)},
    {id:"available",label:"الأيام المتاحة",cell:r=>formatNumber(r.available_days)},
    {id:"deducted",label:"إجمالي الأيام المخصومة",cell:r=>formatNumber(r.deductible_used_days)},
    {id:"remaining",label:"الرصيد المتبقي",cell:r=>formatNumber(r.remaining_days)},
    {id:"state",label:"حالة الرصيد",cell:r=>!r.has_leave_entitlement ? "غير محدد" : r.is_overdrawn ? "متجاوز" : r.remaining_days === 0 ? "رصيد صفري" : "محدد"},
    {id:"details",label:"التفاصيل",cell:r=><Button variant="secondary" onClick={()=>inspect(r)}>تفاصيل الرصيد</Button>},
  ];
  const prefix = f.annual ? "year" : "month";
  return [...identity,
    {id:"entries",label:"عدد السجلات",cell:r=>formatNumber(r[`${prefix}_overtime_entry_count`])},
    {id:"hours",label:"إجمالي الساعات",cell:r=>formatNumber(r[`${prefix}_overtime_hours`])},
    {id:"unrated",label:"ساعات غير مسعّرة",cell:r=>formatNumber(r[`${prefix}_unrated_hours`])},
    {id:"known",label:"المبلغ المحسوب",cell:r=>formatNumber(r[`${prefix}_known_overtime_amount`])},
    {id:"total",label:"إجمالي المستحقات",cell:r=>r[`${prefix}_has_unrated_hours`] ? "تسعير غير مكتمل" : formatNumber(r[`${prefix}_total_overtime_amount`])},
    {id:"history",label:"السجل",cell:r=><Link className="text-link" to={`/hr/overtime?${period}&employee=${r.employee_id}&status=active${f.annual ? "&range=year" : ""}`}>عرض السجلات</Link>},
  ];
}

export default function Reports() {
  const { filters:f,update,reset } = useReportingFilters();
  const { search } = useLocation();
  const query = useReport(f);
  const [details,setDetails] = useState<ReportRow>();
  function select(key: keyof ReportFilters, label:string, options: readonly (readonly [string,string])[]) {
    return <FieldSelect label={label} value={String(f[key])} onChange={v=>update({[key]:v})}
      options={options.map(([value,label])=>({value,label}))} />;
  }
  return <>
    <PageHeader title="التقارير" />
    <nav className="flex flex-wrap gap-2" aria-label="اختيار التقرير">{Object.entries(kinds).map(([kind,label]) =>
      <Link key={kind} className="ui-button" data-variant={kind === f.kind ? "primary" : "secondary"} aria-current={kind === f.kind ? "page" : undefined}
        to={`?report=${kind}&year=${f.year}&month=${f.month}&status=${f.status}&q=${encodeURIComponent(f.search)}`}>{label}</Link>)}</nav>
    <section className={summarySurface + " grid items-end gap-4 md:grid-cols-2 xl:grid-cols-3"} aria-label="مرشحات التقارير">
      <div className="md:col-span-2"><PeriodFilter year={f.year} month={f.kind === "overtime" && !f.annual ? f.month : undefined}
        onApply={(year,m)=>update({year,month:m ?? f.month})} /></div>
      <SearchField key={f.search} label="البحث بالاسم أو الكود" initial={f.search} onSearch={q=>update({q})} />
      {select("status","حالة الموظف",[["active","نشط"],["inactive","غير نشط"],["all","جميع الموظفين"]])}
      {f.kind === "employees" && select("account","حساب الدخول",[["all","جميع الحسابات"],["linked","له حساب"],["missing","بدون حساب"],["inactive","حساب غير نشط"]])}
      {f.kind !== "overtime" && select("entitlement","تعيين رصيد الإجازات",assignment)}
      {f.kind !== "leave" && select("policy","سياسة سعر الساعة النشطة",assignment)}
      {f.kind === "leave" && <>{select("balance","حالة الرصيد",[["all","كل الأرصدة"],["overdrawn","متجاوز"],["zero","رصيد صفري"]])}
        <PolicyFilter value={f.policyId} onChange={policyId=>update({policyId})} /></>}
      {f.kind === "overtime" && <><FieldSelect label="فترة التقرير" value={f.annual ? "year" : "month"} onChange={mode=>update({mode})}
        options={[{value:"month",label:"شهري"},{value:"year",label:"السنة الكاملة"}]} />
        {select("activity","سجلات الإضافي",[["all","جميع الموظفين"],["recorded","لديهم سجلات"],["unrated","لديهم ساعات غير مسعّرة"]])}</>}
      <div><Button variant="ghost" onClick={reset}>إعادة ضبط المرشحات</Button></div>
    </section>
    {f.kind === "overtime" && <p className="text-sm text-muted-foreground">تُحسب المبالغ بأسعار الساعات المسجّلة وقت العمل. يعرض مرشح السياسة التعيين الحالي.</p>}
    <QueryContent result={query}>{({rows,hasNext}) => <><DataTable caption={kinds[f.kind]} rows={rows} columns={columns(f,setDetails,search)}
      rowKey={r=>r.employee_id} mobileCards emptyMessage="لا يوجد موظفون مطابقون للمرشحات." />
      <Pagination page={f.page} hasNext={hasNext} onPage={page=>update({page})} /></>}</QueryContent>
    {details && <FormDialog title="تفاصيل رصيد الإجازات" description={details.full_name} busy={false} dirty={false} onClose={()=>setDetails(undefined)}>
      {()=> <><LeaveBalance data={details} detailed /><LeaveUsage employeeId={details.employee_id} year={f.year} /></>}
    </FormDialog>}
  </>;
}
