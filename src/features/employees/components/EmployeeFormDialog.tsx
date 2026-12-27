import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSaveEmployee } from "@/features/employees/hooks/useSaveEmployee";
import type { EmployeeMaster } from "@/features/employees/types";
import { validateEmployee } from "@/features/employees/validation";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { FormField } from "@/shared/components/forms/FormField";
import { DataRequestError } from "@/shared/lib/data-request-error";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";

export function EmployeeFormDialog({ employee, onClose, onSaved }: {
  employee: EmployeeMaster | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const creating = !employee;
  const initial = {
    employee_code: employee?.employee_code ?? "",
    full_name: employee?.full_name ?? "",
    job_title: employee?.job_title ?? "",
  };
  const [values, setValues] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [discard, setDiscard] = useState(false);
  const submitting = useRef(false);
  const opener = useRef(document.activeElement);
  const firstField = useRef<HTMLInputElement>(null);
  const save = useSaveEmployee(employee?.id);
  const dirty = values.employee_code !== initial.employee_code || values.full_name !== initial.full_name
    || values.job_title !== initial.job_title;
  const errors = validateEmployee(values, creating);
  const codeError = save.error instanceof DataRequestError && save.error.kind === "duplicate"
    ? "كود الموظف مستخدم بالفعل." : errors.employee_code;

  useEffect(() => {
    if (!dirty && !save.isPending) return;
    function preventUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", preventUnload);
    return () => window.removeEventListener("beforeunload", preventUnload);
  }, [dirty, save.isPending]);

  function dismiss() {
    if (submitting.current) return;
    if (dirty) setDiscard(true);
    else onClose();
  }

  function change(key: keyof typeof values, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }));
    if (save.isError) save.reset();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || discard) return;
    setAttempted(true);
    if (errors.employee_code || errors.full_name) {
      event.currentTarget.querySelector<HTMLElement>(errors.employee_code ? "[name=code]" : "[name=fullName]")?.focus();
      return;
    }

    submitting.current = true;
    try {
      const saved = await save.mutateAsync({
        employee_code: values.employee_code.trim(),
        full_name: values.full_name.trim(),
        job_title: values.job_title.trim() || null,
      });
      if (saved) onSaved();
    } catch {
      // The mutation state supplies the translated error below.
    } finally {
      submitting.current = false;
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) dismiss(); }}>
      <DialogContent closeDisabled={save.isPending} onOpenAutoFocus={(event) => {
        event.preventDefault();
        firstField.current?.focus();
      }} onCloseAutoFocus={(event) => {
        event.preventDefault();
        const target = opener.current instanceof HTMLElement && opener.current.isConnected
          ? opener.current : document.querySelector<HTMLElement>("main h1");
        target?.focus();
      }}>
        <DialogTitle className="min-h-10">{creating ? "إضافة موظف" : "تعديل بيانات الموظف"}</DialogTitle>
        <DialogDescription className="mb-4">
          {creating ? "احفظ البيانات الوظيفية أولًا. يمكن إنشاء حساب الدخول من صفحة التفاصيل." : "يمكن تعديل الاسم الكامل والمسمى الوظيفي."}
        </DialogDescription>
        <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
          <fieldset className="grid min-w-0 gap-4" disabled={save.isPending || discard}>
            <FormField label="كود الموظف" error={attempted ? codeError : undefined}>
              {(field) => <Input {...field} ref={creating ? firstField : undefined} name="code" dir="ltr" value={values.employee_code}
                readOnly={!creating} required autoComplete="off" spellCheck={false}
                onChange={(event) => change("employee_code", event.target.value)} />}
            </FormField>
            <FormField label="الاسم الكامل" error={attempted ? errors.full_name : undefined}>
              {(field) => <Input {...field} ref={creating ? undefined : firstField} name="fullName" value={values.full_name}
                required onChange={(event) => change("full_name", event.target.value)} />}
            </FormField>
            <FormField label="المسمى الوظيفي" description="اختياري">
              {(field) => <Input {...field} value={values.job_title} onChange={(event) => change("job_title", event.target.value)} />}
            </FormField>
          </fieldset>
          {save.isError && !(save.error instanceof DataRequestError && save.error.kind === "duplicate") && (
            save.error instanceof DataRequestError && save.error.kind === "denied"
              ? <FeedbackState kind="forbidden" />
              : <FeedbackState kind="error" title="تعذّر حفظ بيانات الموظف." description="راجع القائمة قبل إعادة المحاولة إذا انقطع الاتصال أثناء الحفظ." />
          )}
          {discard ? (
            <div className="grid gap-3">
              <p role="alert">لديك تغييرات غير محفوظة. هل تريد تجاهلها؟</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" ref={(node) => node?.focus()} onClick={() => setDiscard(false)}>متابعة التعديل</Button>
                <Button variant="destructive" onClick={onClose}>تجاهل التغييرات</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" isLoading={save.isPending}>حفظ البيانات</Button>
              <Button variant="secondary" disabled={save.isPending} onClick={dismiss}>إلغاء</Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
