import { Outlet } from "react-router";
import { PortalBrand, PortalHeader } from "@/app/layouts/PortalHeader";
import { SectionNavigation } from "@/app/layouts/SectionNavigation";
import { areaTitles, employeeSections } from "@/app/router/navigation";
import { SignOutButton } from "@/features/auth/components/SignOutButton";

export function EmployeeLayout() {
  return (
    <div className="employee-layout">
      <PortalHeader brand={<PortalBrand subtitle={areaTitles.employee} />} actions={<SignOutButton compact />}>
        <SectionNavigation area="employee" sections={employeeSections} placement="header" />
      </PortalHeader>
      <main id="main-content" className="workspace-content" tabIndex={-1}>
        <Outlet />
      </main>
      <SectionNavigation area="employee" sections={employeeSections} placement="bottom" />
    </div>
  );
}
