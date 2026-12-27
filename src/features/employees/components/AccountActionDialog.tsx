import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { accountActions } from "@/features/employees/account-feedback";
import type { AccountIntent } from "@/features/employees/types";
import { validatePassword } from "@/features/employees/validation";
import { FormField } from "@/shared/components/forms/FormField";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";

export function AccountActionDialog({ intent, employeeName, onConfirm, onClose, restoreFocus }: {
  intent: AccountIntent;
  employeeName: string;
  onConfirm: (password: string) => Promise<void>;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const needsPassword = intent === "create" || intent === "reset_password";
  const destructive = intent === "deactivate" || intent === "finish_deactivation";
  const action = accountActions[intent];
  const errors = validatePassword(password, confirmation);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setAttempted(true);
    if (needsPassword && (errors.password || errors.confirmation)) {
      event.currentTarget.querySelector<HTMLElement>(errors.password ? "[name=password]" : "[name=confirmation]")?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    setPassword("");
    setConfirmation("");
    setVisible(false);
    try {
      await onConfirm(password);
    } finally {
      submitting.current = false;
      onClose();
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting.current) onClose(); }}>
      <DialogContent closeDisabled={pending} onOpenAutoFocus={(event) => {
        event.preventDefault();
        (needsPassword ? passwordField.current : cancel.current)?.focus();
      }} onCloseAutoFocus={(event) => {
        event.preventDefault();
        restoreFocus();
      }}>
        <DialogTitle className="min-h-10">{action.label}</DialogTitle>
        <DialogDescription className="mb-4"><bdi className="font-semibold wrap-anywhere">{employeeName}</bdi> · {action.description}</DialogDescription>
        <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
          {needsPassword && (
            <fieldset className="grid min-w-0 gap-4" disabled={pending}>
              <FormField label="كلمة المرور الجديدة" description="١٢ حرفًا على الأقل، وبحد أقصى ٧٢ بايت."
                error={attempted && !pending ? errors.password : undefined}>
                {(field) => (
                  <div className="flex gap-2">
                    <Input {...field} ref={passwordField} name="password" type={visible ? "text" : "password"} value={password}
                      required dir="ltr" autoComplete="new-password" spellCheck={false} onChange={(event) => setPassword(event.target.value)} />
                    <Button variant="secondary" size="icon" className="shrink-0" aria-label={visible ? "إخفاء كلمتي المرور" : "إظهار كلمتي المرور"}
                      onClick={() => setVisible(!visible)}>
                      {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                    </Button>
                  </div>
                )}
              </FormField>
              <FormField label="تأكيد كلمة المرور" error={attempted && !pending ? errors.confirmation : undefined}>
                {(field) => <Input {...field} name="confirmation" type={visible ? "text" : "password"} value={confirmation}
                  required dir="ltr" autoComplete="new-password" spellCheck={false} onChange={(event) => setConfirmation(event.target.value)} />}
              </FormField>
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={destructive ? "destructive" : "primary"} isLoading={pending}>
              {intent === "create" ? action.label : "تأكيد الإجراء"}
            </Button>
            <Button variant="secondary" ref={cancel} disabled={pending} onClick={onClose}>إلغاء</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
