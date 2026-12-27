import { lazy, Suspense } from "react";
import { Link, useSearchParams } from "react-router";
import { LeavePoliciesSection } from "@/features/leave/pages/HRPoliciesPage";
import { LoadingSkeleton } from "@/shared/components/display/LoadingSkeleton";
import { PageHeader } from "@/shared/components/display/PageHeader";

const OvertimePoliciesSection = lazy(async () => ({
  default: (await import("@/features/overtime/components/OvertimePoliciesSection")).OvertimePoliciesSection,
}));

export default function HRPoliciesPage() {
  const [params] = useSearchParams();
  const overtime = params.get("section") === "overtime";
  return (
    <>
      <PageHeader title="السياسات" />
      <nav className="flex flex-wrap gap-2" aria-label="أقسام السياسات">
        <Link to="/hr/policies" className="ui-button" data-variant={overtime ? "secondary" : "primary"}
          aria-current={overtime ? undefined : "page"}>سياسات الإجازات</Link>
        <Link to="/hr/policies?section=overtime" className="ui-button" data-variant={overtime ? "primary" : "secondary"}
          aria-current={overtime ? "page" : undefined}>سياسات العمل الإضافي</Link>
      </nav>
      {overtime ? <Suspense fallback={<LoadingSkeleton />}><OvertimePoliciesSection /></Suspense> : <LeavePoliciesSection />}
    </>
  );
}
