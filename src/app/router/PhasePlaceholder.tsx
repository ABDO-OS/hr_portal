import { Link, useNavigate } from "react-router";
import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { PageHeader } from "@/shared/components/display/PageHeader";
import { messages } from "@/shared/config/messages";

export function PhasePlaceholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <FeedbackState kind="pending" />
    </>
  );
}

export function RouteMessage({ forbidden = false }: { forbidden?: boolean }) {
  const navigate = useNavigate();
  const { state } = useAuth();
  const role = state.status === "authorized" ? state.profile.role : null;

  return (
    <section className="public-card">
      <PageHeader
        title={forbidden ? messages.forbidden : "الصفحة غير موجودة"}
        description={forbidden ? "صلاحيات حسابك لا تشمل هذه الصفحة." : "تحقق من عنوان الصفحة."}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Link className="text-link" to={role ? `/${role}` : "/login"}>
          {role ? "العودة إلى بوابتي" : "العودة إلى تسجيل الدخول"}
        </Link>
        {role && <SignOutButton onSignOut={() => void navigate("/login", { replace: true })} />}
      </div>
    </section>
  );
}
