import { Link } from "react-router";
import { MetricList, PeriodFilter, summarySurface } from "@/features/employee/reporting";
import { monthStart } from "@/features/employee/period";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { formatNumber, formatReportingMonth, formatYear } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { useDashboard, useReportingFilters } from "./hooks";

export default function Dashboard() {
  const { filters: {year, month, status}, update, reset } = useReportingFilters();
  const inactive = status === "all";
  const query = useDashboard(year, month, inactive);
  const period = `year=${year}&month=${month}`;
  const scope = inactive ? "all" : "active";
  const report = `/hr/reports?${period}&status=${scope}`;
  const directory = `/hr/employees?${period}`;
  const windowLabel = formatReportingMonth(monthStart(year, month));
  const quick = [
    ["إضافة موظف", directory + "&action=new"], ["تسجيل إجازة", "/hr/leave?section=new&" + period],
    ["تسجيل عمل إضافي", "/hr/overtime?section=new&" + period], ["استيراد ملف Excel", "/hr/imports"],
  ];
  return <>
    <PageHeader title="لوحة التحكم" description={windowLabel} actions={<Link className="ui-button" data-variant="secondary" to={report}>عرض التقارير</Link>} />
    <section className={summarySurface + " flex flex-wrap items-end gap-4"} aria-label="فترة لوحة التحكم">
      <PeriodFilter year={year} month={month} onApply={(year, selected) => update({year, month: selected ?? month})} />
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={inactive}
        onChange={(e) => update({status: e.target.checked ? "all" : "active"})} />تضمين الموظفين غير النشطين</label>
      <Button variant="secondary" isLoading={query.isFetching} onClick={() => void query.refetch()}>تحديث البيانات</Button>
      <Button variant="ghost" onClick={reset}>إعادة ضبط المرشحات</Button>
    </section>
    <nav aria-label="إجراءات سريعة" className="flex flex-wrap gap-2">{quick.map(([label, to]) =>
      <Link key={label} className="ui-button" data-variant="secondary" to={to ?? "/hr"}>{label}</Link>)}</nav>
    <QueryContent result={query}>{(d) => {
      const issues: [string, number, string][] = [
        ["موظفون بدون حساب دخول", d.missingAccount, directory + "&account=unlinked&status=" + scope],
        ["موظفون بدون رصيد إجازات محدد", d.missing, report + "&report=leave&entitlement=missing"],
        ["موظفون تجاوزوا رصيد الإجازات", d.overdrawn, report + "&report=leave&balance=overdrawn"],
        ["موظفون بدون سياسة عمل إضافي نشطة", d.missingPolicy, "/hr/overtime?section=assignments&assignment=missing&" + period + "&employeeStatus=" + scope],
        ["ساعات إضافية بدون سعر محدد خلال الشهر", d.monthly.unrated, report + "&report=overtime&activity=unrated"],
      ];
      const alerts = issues.filter(([, count]) => count > 0);
      return <>
        <section className={summarySurface}>
          <h2 className="mb-4 text-xl font-bold">الموظفون على مستوى المنشأة</h2>
          <MetricList items={([["إجمالي الموظفين",d.total,"all"],["الموظفون النشطون",d.active,"active"],["الموظفون غير النشطين",d.inactive,"inactive"]] as const)
            .map(([label,count,state]) => ({label,value:<Link className="text-link" to={directory + "&status=" + state}>{formatNumber(count)}</Link>}))} />
        </section>
        <section className={summarySurface}>
          <h2 className="text-xl font-bold">عناصر تحتاج إلى مراجعة</h2>
          <p className="my-2 text-sm text-muted-foreground">{inactive ? "جميع الموظفين" : "الموظفون النشطون"} · {formatNumber(d.scope)} موظف</p>
          {alerts.length ? <ul className="divide-y divide-border">{alerts.map(([label,count,to]) =>
            <li key={label}><Link to={to} className="flex min-h-11 items-center justify-between gap-3 text-link">{label}
              <strong className="text-warning">{formatNumber(count)}</strong></Link></li>)}</ul>
            : <p className="text-success">لا توجد عناصر تحتاج إلى مراجعة في النطاق المحدد.</p>}
        </section>
        <section className={summarySurface}>
          <h2 className="mb-4 text-xl font-bold">الحسابات وأرصدة الإجازات · {formatYear(year)}</h2>
          <MetricList items={[
            {label:"بدون حساب دخول",value:formatNumber(d.missingAccount)}, {label:"حسابات الدخول غير النشطة",value:formatNumber(d.inactiveAccount)},
            {label:"موظفون لهم رصيد محدد",value:formatNumber(d.assigned)}, {label:"بدون رصيد محدد",value:formatNumber(d.missing)},
            {label:"متجاوزون للرصيد",value:formatNumber(d.overdrawn)}, {label:"مجموع الأيام المتبقية المعروفة",value:formatNumber(d.knownRemaining)},
            {label:"إجمالي الأيام المتبقية",value:d.remaining === null ? "غير مكتمل لغياب أرصدة" : formatNumber(d.remaining)},
          ]} />
        </section>
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">{([["شهري",d.monthly,windowLabel],["سنوي",d.yearly,formatYear(year)]] as const).map(([mode, v, label]) =>
          <section key={mode} className={summarySurface}><h2 className="mb-4 text-xl font-bold">العمل الإضافي · {label}</h2>
            <MetricList items={[
              {label:"الساعات",value:formatNumber(v.hours)}, {label:"السجلات",value:formatNumber(v.entries)},
              {label:"الساعات غير المسعّرة",value:formatNumber(v.unrated)}, {label:"المبلغ المحسوب",value:formatNumber(v.known)},
              {label:"إجمالي التكلفة",value:v.total === null ? "غير مكتمل" : formatNumber(v.total)},
              ...(mode === "شهري" ? [{label:"موظفون بساعات إضافية",value:formatNumber(d.monthEmployees)},
                {label:"بدون سياسة سعر نشطة",value:formatNumber(d.missingPolicy)}] : []),
            ]} />
          </section>)}</div>
      </>;
    }}</QueryContent>
  </>;
}
