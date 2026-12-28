import { lazy, Suspense, type ReactNode } from "react";
import { DirectionProvider } from "@radix-ui/react-direction";
import { Navigate, Route, Routes } from "react-router";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { EmployeeLayout } from "@/app/layouts/EmployeeLayout";
import { HRLayout } from "@/app/layouts/HRLayout";
import { AuthProvider } from "@/app/providers/AuthProvider";
import { ThemeProvider } from "@/app/providers/ThemeProvider";
import { employeeSections, hrSections, type Section } from "@/app/router/navigation";
import { PhasePlaceholder, RouteMessage } from "@/app/router/PhasePlaceholder";
import { RequireRole } from "@/app/router/RequireRole";
import { RouteEffects } from "@/app/router/RouteEffects";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { direction } from "@/shared/config/locale";
import { messages } from "@/shared/config/messages";
import { LoadingSkeleton } from "@/shared/components/display/LoadingSkeleton";
import { PageHeader } from "@/shared/components/display/PageHeader";

const employeePages = {
  "": lazy(() => import("@/features/employee/pages/DashboardPage")),
  leave: lazy(() => import("@/features/employee/pages/LeavePage")),
  overtime: lazy(() => import("@/features/employee/pages/OvertimePage")),
  profile: lazy(() => import("@/features/employee/pages/ProfilePage")),
};

const EmployeeDirectoryPage = lazy(() => import("@/features/employees/pages/EmployeeDirectoryPage"));
const EmployeeDetailsPage = lazy(() => import("@/features/employees/pages/EmployeeDetailsPage"));
const HRLeavePage = lazy(() => import("@/features/leave/pages/HRLeavePage"));
const HRPoliciesPage = lazy(() => import("@/app/pages/HRPoliciesPage"));
const HROvertimePage = lazy(() => import("@/features/overtime/pages/HROvertimePage"));
const HRImportsPage = lazy(() => import("@/features/imports/pages/HRImportsPage"));

function EmployeePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title} />
      <Suspense fallback={<LoadingSkeleton />}>{children}</Suspense>
    </>
  );
}

function sectionRoutes(sections: readonly Section[]) {
  return sections.map(({ path, label }) => path ? (
    <Route key={path} path={path} element={<PhasePlaceholder title={label} />} />
  ) : (
    <Route key={label} index element={<PhasePlaceholder title={label} />} />
  ));
}

export function App() {
  return (
    <DirectionProvider dir={direction}>
      <ThemeProvider>
        <AuthProvider>
          <a className="skip-link" href="#main-content">{messages.skipToContent}</a>
          <Routes>
            <Route element={<AuthLayout />}>
              <Route index element={<Navigate to="/login" replace />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="403" element={<RouteMessage forbidden />} />
              <Route path="*" element={<RouteMessage />} />
            </Route>
            <Route element={<RequireRole role="employee" />}>
              <Route path="employee" element={<EmployeeLayout />}>
                {employeeSections.map(({ path, label }) => {
                  const Page = employeePages[path];
                  const element = <EmployeePage title={label}><Page /></EmployeePage>;
                  return path ? <Route key={path} path={path} element={element} /> : <Route key={label} index element={element} />;
                })}
              </Route>
            </Route>
            <Route element={<RequireRole role="hr" />}>
              <Route path="hr" element={<HRLayout />}>
                {sectionRoutes(hrSections.filter(({ path }) => !["employees", "leave", "overtime", "policies", "imports"].includes(path)))}
                <Route path="imports" element={
                  <Suspense fallback={<><PageHeader title="استيراد الملفات" /><LoadingSkeleton /></>}>
                    <HRImportsPage />
                  </Suspense>
                } />
                <Route path="overtime" element={
                  <Suspense fallback={<><PageHeader title="إدارة العمل الإضافي" /><LoadingSkeleton /></>}>
                    <HROvertimePage />
                  </Suspense>
                } />
                <Route path="leave" element={
                  <Suspense fallback={<><PageHeader title="إدارة الإجازات" /><LoadingSkeleton /></>}>
                    <HRLeavePage />
                  </Suspense>
                } />
                <Route path="policies" element={
                  <Suspense fallback={<><PageHeader title="السياسات" /><LoadingSkeleton /></>}>
                    <HRPoliciesPage />
                  </Suspense>
                } />
                <Route path="employees" element={
                  <Suspense fallback={<><PageHeader title="الموظفون" /><LoadingSkeleton /></>}>
                    <EmployeeDirectoryPage />
                  </Suspense>
                } />
                <Route path="employees/:id" element={
                  <Suspense fallback={<><PageHeader title="تفاصيل الموظف" /><LoadingSkeleton /></>}>
                    <EmployeeDetailsPage />
                  </Suspense>
                } />
              </Route>
            </Route>
          </Routes>
          <RouteEffects />
        </AuthProvider>
      </ThemeProvider>
    </DirectionProvider>
  );
}
