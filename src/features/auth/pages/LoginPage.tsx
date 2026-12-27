import { LockKeyhole } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { AuthStatus } from "@/features/auth/components/AuthStatus";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { authMessages, signInErrors } from "@/features/auth/messages";
import type { FailureKind, Role } from "@/features/auth/types";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { FormField } from "@/shared/components/forms/FormField";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/Select";

function LoginForm({ expired = false, configured = true }: { expired?: boolean; configured?: boolean }) {
  const { signIn } = useAuth();
  const [method, setMethod] = useState<Role>("employee");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<FailureKind>();
  const submitting = useRef(false);
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const identifierLabel = method === "employee" ? "كود الموظف" : "البريد الإلكتروني";

  const identifierError = !identifier.trim()
    ? (method === "employee" ? "أدخل كود الموظف." : "أدخل البريد الإلكتروني.")
    : method === "hr" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(identifier.trim())
      ? "أدخل بريداً إلكترونياً صالحاً."
      : undefined;
  const passwordError = password.length === 0 ? "أدخل كلمة المرور." : undefined;

  function changeMethod(value: string) {
    if (value !== "employee" && value !== "hr") return;
    setMethod(value);
    setIdentifier("");
    setPassword("");
    setAttempted(false);
    setFailure(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || submitting.current) return;

    setAttempted(true);
    setFailure(undefined);
    if (identifierError) {
      identifierRef.current?.focus();
      return;
    }
    if (passwordError) {
      passwordRef.current?.focus();
      return;
    }

    submitting.current = true;
    setPending(true);
    try {
      const error = await signIn({ method, identifier, password });
      if (error) setFailure(error);
      else setPassword("");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <section className="public-card">
      <span className="public-icon"><LockKeyhole aria-hidden="true" className="size-6" /></span>
      <PageHeader title={authMessages.signIn} />
      <form className="grid w-full min-w-0 gap-4" noValidate onSubmit={submit}>
        {!configured && <FeedbackState kind="error" title={authMessages.configuration} />}
        {expired && !failure && <FeedbackState kind="error" title={authMessages.expired} />}
        {failure && <FeedbackState kind="error" title={signInErrors[failure]} />}
        <fieldset className="grid min-w-0 gap-4" disabled={!configured || pending}>
          <Select value={method} onValueChange={changeMethod} disabled={!configured || pending}>
            <FormField label="نوع الحساب">
              {(field) => <SelectTrigger {...field}><SelectValue /></SelectTrigger>}
            </FormField>
            <SelectContent>
              <SelectItem value="employee">الموظف</SelectItem>
              <SelectItem value="hr">الموارد البشرية</SelectItem>
            </SelectContent>
          </Select>
          <FormField label={identifierLabel} error={attempted ? identifierError : undefined}>
            {(field) => (
              <Input
                {...field}
                ref={identifierRef}
                type={method === "hr" ? "email" : "text"}
                dir="ltr"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={identifier}
                onChange={(event) => { setIdentifier(event.target.value); setFailure(undefined); }}
              />
            )}
          </FormField>
          <FormField label="كلمة المرور" error={attempted ? passwordError : undefined}>
            {(field) => (
              <Input
                {...field}
                ref={passwordRef}
                type="password"
                dir="ltr"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => { setPassword(event.target.value); setFailure(undefined); }}
              />
            )}
          </FormField>
        </fieldset>
        <Button type="submit" disabled={!configured} isLoading={pending}>
          {pending ? "جارٍ تسجيل الدخول…" : authMessages.signIn}
        </Button>
      </form>
    </section>
  );
}

export function LoginPage() {
  const { state } = useAuth();

  if (state.status === "authorized") return <Navigate to={`/${state.profile.role}`} replace />;
  if (state.status === "signedOut") return <LoginForm expired={state.expired} />;
  if (state.status === "unavailable" && state.reason === "configuration") return <LoginForm configured={false} />;

  return <AuthStatus state={state} />;
}
