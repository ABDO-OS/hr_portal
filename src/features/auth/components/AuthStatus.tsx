import { Link } from "react-router";
import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { authMessages, denialMessages } from "@/features/auth/messages";
import type { AuthState } from "@/features/auth/types";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { messages } from "@/shared/config/messages";
import { Button } from "@/shared/ui/Button";

type PendingState = Exclude<AuthState, { status: "authorized" | "signedOut" }>;

const verificationErrors = {
  configuration: authMessages.configuration,
  temporary: "تعذر الاتصال للتحقق من الجلسة. حاول مرة أخرى.",
  limited: "انتظر قليلاً ثم أعد محاولة التحقق من الجلسة.",
  unexpected: "تعذر التحقق من الجلسة. حاول مرة أخرى.",
} as const;

export function AuthStatus({ state }: { state: PendingState }) {
  const { retry, signOut } = useAuth();
  const title = state.status === "denied" ? messages.forbidden : "حالة الجلسة";

  return (
    <section className="public-card">
      <PageHeader title={title} />
      <div className="w-full min-w-0">
        {state.status === "checking" && (
          <FeedbackState
            kind="loading"
            title={state.operation === "signOut" ? "جارٍ تسجيل الخروج…" : authMessages.verification}
          />
        )}
        {state.status === "denied" && (
          <FeedbackState kind="forbidden" title={denialMessages[state.reason]} action={<SignOutButton />} />
        )}
        {state.status === "signOutFailed" && (
          <FeedbackState
            kind="error"
            title="تعذر إتمام تسجيل الخروج."
            action={<Button variant="secondary" onClick={() => void signOut()}>{messages.retry}</Button>}
          />
        )}
        {state.status === "unavailable" && (
          <FeedbackState
            kind="error"
            title={verificationErrors[state.reason]}
            action={state.reason === "configuration"
              ? <Link to="/login" className="text-link">العودة إلى تسجيل الدخول</Link>
              : <Button variant="secondary" onClick={retry}>{messages.retry}</Button>}
          />
        )}
      </div>
    </section>
  );
}
