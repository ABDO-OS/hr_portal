import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { MetricList, summarySurface } from "@/features/employee/components/EmployeeSummary";
import { QueryContent } from "@/features/employee/components/QueryContent";
import { useEmployeeProfile } from "@/features/employee/hooks/useEmployeeData";
import { FeedbackState } from "@/shared/components/display/FeedbackState";
import { messages } from "@/shared/config/messages";

export default function ProfilePage() {
  const profile = useEmployeeProfile();
  return (
    <div className="grid min-w-0 gap-4">
      <QueryContent result={profile}>{(data) => data ? (
        <section className={summarySurface} aria-labelledby="profile-name">
          <h2 id="profile-name" className="mb-4 text-xl font-bold wrap-anywhere">{data.full_name}</h2>
          <MetricList items={[
            { label: "كود الموظف", value: <bdi dir="ltr" className="wrap-anywhere">{data.employee_code}</bdi> },
            { label: "المسمى الوظيفي", value: data.job_title ?? messages.unavailable },
            { label: "حالة الحساب", value: <span className={data.is_active ? "text-success" : "text-muted-foreground"}>
              {data.is_active ? "نشط" : "غير نشط"}
            </span> },
          ]} />
        </section>
      ) : <FeedbackState kind="empty" title="لا تتوفر بيانات الموظف حالياً." />}</QueryContent>
      <div><SignOutButton /></div>
    </div>
  );
}
