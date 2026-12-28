import { useState } from "react";
import { validYear } from "@/features/employee/period";
import { useLeavePolicies } from "@/features/leave/hooks/useHRLeave";
import { importLimitError, reconciliationLimitError, reconciliationNeedsReview } from "@/features/imports/contract";
import { useImportReview } from "@/features/imports/hooks/useImportReview";
import { useWorkbookSource } from "@/features/imports/hooks/useWorkbookSource";
import { comparisonIdentities, normalizedHeaders, normalizeSheet, yearHints } from "@/features/imports/normalize";
import { isImportType, type FileSettings, type Identity, type ImportPayload, type ImportType } from "@/features/imports/types";
import { WorkbookError } from "@/features/imports/workbook-limits";
import { ConfirmDialog } from "@/shared/components/actions/ConfirmDialog";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { QueryContent } from "@/shared/components/display/QueryContent";
import { FieldSelect } from "@/shared/components/forms/FieldSelect";
import { FormField } from "@/shared/components/forms/FormField";
import { isDateOnly } from "@/shared/lib/input-validation";
import { formatNumber } from "@/shared/lib/formatters";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { ImportPreview } from "./ImportPreview";
import { ImportTable } from "./ImportTables";
import { ReconciliationPanel, type Decision } from "./ReconciliationPanel";
import { WorkbookInput } from "./WorkbookInput";

type Analysis = ReturnType<typeof normalizeSheet>;
type Receipt = { status: "committed" | "no_changes"; inserted: number; skipped: number };
const options = [
  { value: "employees", label: "استيراد الموظفين" },
  { value: "leave", label: "استيراد الإجازات" },
  { value: "overtime", label: "استيراد العمل الإضافي" },
];
const steps = ["اختيار الملف", "التحقق من البيانات", "مراجعة البيانات", "تأكيد الاستيراد", "النتيجة"];

function LeavePolicyField({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  const query = useLeavePolicies();
  return <QueryContent result={query}>{(policies) => (
    <FieldSelect label="سياسة الإجازات الافتراضية" value={value || "none"} disabled={disabled}
      onChange={(value) => onChange(value === "none" ? "" : value)}
      options={[{ value: "none", label: "دون سياسة افتراضية" }, ...policies.filter((policy) => policy.is_active)
        .map((policy) => ({ value: policy.id, label: policy.name }))]} />
  )}</QueryContent>;
}

export function ImportWorkflow({ actor, initialType }: { actor: string; initialType: ImportType }) {
  const primary = useWorkbookSource();
  const companion = useWorkbookSource();
  const remote = useImportReview(actor);
  const [type, setType] = useState(initialType);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [policyId, setPolicyId] = useState("");
  const [yearConfirmed, setYearConfirmed] = useState(false);
  const [local, setLocal] = useState<Analysis>();
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());
  const [decisions, setDecisions] = useState<ReadonlyMap<string, Decision>>(new Map());
  const [warningAccepted, setWarningAccepted] = useState(false);
  const [comparisonInvalid, setComparisonInvalid] = useState<readonly number[]>([]);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const busy = Boolean(remote.phase || remote.request?.phase === "pending");
  const records = type !== "employees";
  const settings: FileSettings = { type, year: Number(year), month: month ? `${month}-01` : "", policyId };
  const conflictingYears = records ? yearHints(primary.file?.name ?? "", primary.sheet, type === "leave" ? year : month.slice(0, 4)) : [];
  const periodReady = type === "employees" || (type === "leave"
    ? /^\d{4}$/u.test(year) && validYear(settings.year)
    : isDateOnly(settings.month) && validYear(Number(month.slice(0, 4))));

  function invalidateMatching() {
    remote.resetReview();
    setDecisions(new Map());
    setComparisonInvalid([]);
    setWarningAccepted(false);
    setError("");
  }

  function invalidateLocal() {
    invalidateMatching();
    setYearConfirmed(false);
    setLocal(undefined);
    setExcluded(new Set());
  }

  function reset() {
    invalidateLocal();
    primary.remove();
    companion.remove();
    setYear("");
    setMonth("");
    setPolicyId("");
    setConfirm(false);
    setReceipt(undefined);
  }

  function analyze(skip: ReadonlySet<number>) {
    if (!primary.workbook || !primary.sheet || !periodReady || (conflictingYears.length > 0 && !yearConfirmed)) return;
    invalidateMatching();
    setExcluded(skip);
    setLocal(undefined);
    try {
      setLocal(normalizeSheet(primary.workbook.sheet(primary.sheet), settings, skip));
    } catch (problem) {
      setError(problem instanceof WorkbookError ? problem.message : "تعذّر استخراج صفوف الورقة.");
    }
  }

  const primaryCodes = new Set(local?.items.map((item) => item.row.employee_code));
  const hasLocalErrors = local?.issues.some((issue) => issue.kind === "error");
  const hasWarnings = Boolean(local?.issues.some((issue) => issue.kind === "warning") || comparisonInvalid.length);
  const items = local?.items.filter((item) => decisions.get(item.row.employee_code) !== "exclude") ?? [];
  const matched = new Map(remote.match?.rows.map((row) => [row.code, row]));
  const unresolved = new Set(items.filter((item) => {
    if (!records) return false;
    const code = item.row.employee_code;
    const row = matched.get(code);
    return !row?.employee_id || (reconciliationNeedsReview(row) && decisions.get(code) !== "accept");
  }).map((item) => item.row.employee_code)).size;

  const payload: ImportPayload | undefined = primary.file && local ? {
    p_import_type: type,
    p_file_name: primary.file.name.trim(),
    p_rows: items.map((item) => item.row),
    ...(type === "leave" && { p_year: settings.year, ...(policyId && { p_default_policy_id: policyId }) }),
    ...(type === "overtime" && { p_month: settings.month }),
  } : undefined;

  const payloadError = payload && importLimitError(payload);
  const ready = Boolean(payload && !busy && !remote.request && !hasLocalErrors && !payloadError &&
    (!hasWarnings || warningAccepted) && (!records || (remote.match && !remote.match.invalid.length && unresolved === 0)));

  function match() {
    if (!local || !records || hasLocalErrors || !primaryCodes.size || busy) return;
    setError("");
    setDecisions(new Map());
    setComparisonInvalid([]);
    setWarningAccepted(false);
    try {
      const identities = [...new Map(local.items.map((item) => [item.identity.employee_code, item.identity])).values()];
      let other: Identity[] = [];
      if (companion.workbook && companion.sheet) {
        const comparison = comparisonIdentities(companion.workbook.sheet(companion.sheet));
        other = comparison.identities;
        setComparisonInvalid(comparison.invalidSourceRows);
      }
      const leave = type === "leave" ? identities : other;
      const overtime = type === "overtime" ? identities : other;
      const limit = reconciliationLimitError(leave, overtime);
      if (limit) { setError(limit); return; }
      void remote.matchEmployees(leave, overtime);
    } catch (problem) {
      setError(problem instanceof WorkbookError ? problem.message : "تعذّر قراءة ملف المطابقة.");
    }
  }

  async function commit() {
    const outcome = await remote.commit();
    setConfirm(false);
    if (outcome?.status === "committed" || outcome?.status === "no_changes") {
      reset();
      setReceipt({ status: outcome.status, inserted: outcome.would_insert, skipped: outcome.would_skip });
    }
  }

  const step = receipt ? 4 : confirm ? 3 : remote.review || remote.match ? 2 : primary.workbook ? 1 : 0;
  return (
    <>
      <ol className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="مراحل الاستيراد">
        {steps.map((label, index) => (
          <li key={label} aria-current={index === step ? "step" : undefined}
            className={index === step ? "font-bold text-primary" : "text-muted-foreground"}>
            {formatNumber(index + 1)}. {label}
          </li>
        ))}
      </ol>
      {remote.request?.phase === "pending" && <FeedbackState kind="loading" title="جارٍ تأكيد دفعة الاستيراد…" />}
      {remote.request?.phase === "uncertain" && (
        <FeedbackState kind="error" title="نتيجة التأكيد غير مؤكدة."
          description="حدّث السجل والبيانات قبل إنشاء معاينة أخرى."
          action={<Button variant="secondary" isLoading={remote.phase === "refresh"} onClick={() => void remote.refresh()}>تحديث السجل والبيانات</Button>} />
      )}
      {remote.error && <FeedbackState kind="error" title={remote.error} />}
      {receipt ? (
        <FeedbackState kind={receipt.status === "committed" ? "success" : "empty"}
          title={receipt.status === "committed" ? "اكتمل الاستيراد." : "البيانات المطابقة موجودة بالفعل."}
          description={receipt.status === "committed" ? `أضيف ${formatNumber(receipt.inserted)} سجل. تم تخطّي ${formatNumber(receipt.skipped)} سجل مطابق.`
            : `لا حاجة إلى تغييرات. تم تخطّي ${formatNumber(receipt.skipped)} سجل مطابق.`}
          action={<Button onClick={reset}>بدء استيراد جديد</Button>} />
      ) : (
        <>
          <fieldset disabled={busy} className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="max-w-sm">
              <FieldSelect label="نوع الاستيراد" value={type} disabled={busy} options={options} onChange={(value) => {
                if (isImportType(value) && value !== type) { reset(); setType(value); }
              }} />
            </div>
            <WorkbookInput source={primary} label="اختيار ملف Excel" disabled={busy} onChange={invalidateLocal} />
            {records && <div className="grid items-start gap-3 sm:grid-cols-2">
              {type === "leave" && <FormField label="سنة الإجازات" description="اختر السنة التي ستُسجّل لها الأرصدة.">
                {(field) => <Input {...field} type="number" inputMode="numeric" min={1900} max={9999} value={year}
                  onChange={(event) => { invalidateLocal(); setYear(event.target.value); }} />}
              </FormField>}
              {type === "overtime" && <FormField label="شهر العمل الإضافي">
                {(field) => <Input {...field} dir="ltr" type="month" min="1900-01" max="9999-12" value={month}
                  onChange={(event) => { invalidateLocal(); setMonth(event.target.value); }} />}
              </FormField>}
              {type === "leave" && <LeavePolicyField value={policyId} disabled={busy}
                onChange={(id) => { remote.resetPreview(); setPolicyId(id); }} />}
            </div>}
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">صيغة الأعمدة المطبّعة</summary>
              <p className="mt-2 text-muted-foreground">ضع العناوين في الصف الأول. استخدم كود الموظف نصًا أو تنسيق أصفار صريحًا.</p>
              <p className="mt-2 wrap-anywhere" dir="ltr">{normalizedHeaders(type).join(" · ")}</p>
              {type === "leave" && <p className="mt-2 text-muted-foreground">كرّر بيانات الاستحقاق لكل بند استخدام. اترك الشهر فارغًا للبند السنوي.</p>}
              {type === "overtime" && <p className="mt-2 text-muted-foreground">ضع كل يوم عمل في صف. اترك السعر التاريخي فارغًا إذا كان مجهولًا.</p>}
            </details>
            {conflictingYears.length > 0 && <label className="flex items-start gap-2 text-sm font-semibold text-warning">
              <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" checked={yearConfirmed}
                onChange={(event) => { invalidateLocal(); setYearConfirmed(event.target.checked); }} />
              ظهرت سنوات مختلفة في الملف أو الورقة أو الفترة ({conflictingYears.join("، ")}). أؤكد الفترة المحددة.
            </label>}
            {error && <FeedbackState kind="error" title={error} />}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => analyze(excluded)} disabled={busy || !primary.workbook || !primary.sheet || !periodReady ||
                (conflictingYears.length > 0 && !yearConfirmed)}>قراءة البيانات والتحقق</Button>
              {primary.file && <Button variant="ghost" onClick={reset}>إلغاء الاستيراد</Button>}
            </div>
          </fieldset>

          {local && (
            <section className="grid min-w-0 gap-4" aria-labelledby="import-local-title">
              <h2 id="import-local-title" className="text-xl font-bold">التحقق المحلي</h2>
              <p className="text-sm text-muted-foreground">صفوف المصدر {formatNumber(local.sourceCount)} · الصفوف المطبّعة {formatNumber(items.length)}
                {" · "}صفوف استُبعدت يدويًا {formatNumber(excluded.size)}</p>
              {local.issues.length > 0 && (
                <ImportTable caption="ملاحظات الملف" rows={local.issues} rowKey={(issue) => `${issue.row}:${issue.message}`}
                  columns={[
                    { id: "row", label: "صف الملف", cell: (issue) => formatNumber(issue.row) },
                    { id: "issue", label: "الملاحظة", cell: (issue) => issue.message },
                  ]}
                  actions={(issue) => <Button variant="secondary" disabled={busy} onClick={() => analyze(new Set([...excluded, issue.row]))}>استبعاد الصف</Button>} />
              )}
              {excluded.size > 0 && <div><Button variant="secondary" disabled={busy} onClick={() => analyze(new Set())}>استعادة الصفوف المستبعدة</Button></div>}
              {records && (
                <>
                  <details className="rounded-xl border border-border bg-card p-4">
                    <summary className="cursor-pointer font-semibold">إضافة ملف مقابل للمطابقة بين المصدرين</summary>
                    <div className="mt-3">
                      <p className="mb-3 text-sm text-muted-foreground">
                        {type === "leave" ? "اختر ملف العمل الإضافي" : "اختر ملف الإجازات"}. تُقرأ منه أعمدة الهوية للمقارنة.
                      </p>
                      <WorkbookInput source={companion} label="اختيار ملف المطابقة" disabled={busy} onChange={invalidateMatching} />
                    </div>
                  </details>
                  <div><Button variant="secondary" isLoading={remote.phase === "match"}
                    disabled={busy || Boolean(remote.request) || hasLocalErrors || !local.items.length ||
                      Boolean(companion.file && (!companion.workbook || !companion.sheet))}
                    onClick={match}>مطابقة أكواد الموظفين</Button></div>
                  {comparisonInvalid.length > 0 && <ImportTable caption="صفوف مستبعدة من ملف المطابقة"
                    rows={comparisonInvalid} rowKey={(row) => row} columns={[
                      { id: "row", label: "صف الملف", cell: formatNumber },
                      { id: "reason", label: "سبب الاستبعاد", cell: () => "بيانات الهوية غير صالحة." },
                    ]} />}
                  {remote.match && (
                    <ReconciliationPanel result={remote.match} primaryCodes={primaryCodes} decisions={decisions} disabled={busy}
                      onDecision={(code, decision) => {
                        remote.resetPreview();
                        const next = new Map(decisions);
                        if (decision) next.set(code, decision);
                        else next.delete(code);
                        setDecisions(next);
                      }} />
                  )}
                </>
              )}
              {hasWarnings && <label className="flex items-start gap-2 text-sm">
                <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" checked={warningAccepted} disabled={busy}
                  onChange={(event) => { remote.resetPreview(); setWarningAccepted(event.target.checked); }} />
                راجعت ملاحظات المصدر والصفوف المستبعدة.
              </label>}
              {payloadError && <p className="text-sm text-destructive">{payloadError}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={!ready} isLoading={remote.phase === "preview"} onClick={() => {
                  if (payload) void remote.preview(payload, items.map((item) => item.sourceRows));
                }}>طلب معاينة الاستيراد</Button>
              </div>
            </section>
          )}
          {remote.review && <ImportPreview result={remote.review.result} payload={remote.review.payload} sourceRows={remote.review.sourceRows}
            busy={busy} onExclude={(rows) => analyze(new Set([...excluded, ...rows]))} />}
          {remote.review?.result.status === "preview" && remote.review.result.preview_token && remote.review.result.blocked_rows === 0 &&
            <div><Button disabled={busy || Boolean(remote.request)} onClick={() => setConfirm(true)}>مراجعة التأكيد</Button></div>}
          {confirm && <ConfirmDialog title="تأكيد الاستيراد"
            description="سيحفظ الخادم الدفعة التي راجعتها بالملف والفترة والصفوف نفسها."
            confirmLabel="تأكيد الاستيراد" busy={Boolean(remote.phase)} onClose={() => setConfirm(false)} onConfirm={() => void commit()} />}
        </>
      )}
    </>
  );
}
