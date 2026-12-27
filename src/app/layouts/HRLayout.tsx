import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Outlet, useLocation } from "react-router";
import { PortalBrand, PortalHeader } from "@/app/layouts/PortalHeader";
import { SectionNavigation } from "@/app/layouts/SectionNavigation";
import { areaTitles, hrSections } from "@/app/router/navigation";
import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/Dialog";

function HRMobileNavigation() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="icon" aria-label="فتح قائمة التنقل">
          <Menu aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent placement="start">
        <DialogTitle>{areaTitles.hr}</DialogTitle>
        <DialogDescription className="sr-only">اختر الصفحة التي تريد فتحها.</DialogDescription>
        <SectionNavigation area="hr" sections={hrSections} placement="vertical" onNavigate={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function HRLayout() {
  const { pathname } = useLocation();

  return (
    <div className="hr-layout">
      <aside className="hr-sidebar">
        <PortalBrand />
        <SectionNavigation area="hr" sections={hrSections} placement="vertical" />
      </aside>
      <div className="hr-workspace">
        <PortalHeader brand={
          <>
            <div className="hr-mobile-menu"><HRMobileNavigation key={pathname} /></div>
            <PortalBrand subtitle={areaTitles.hr} />
            <span className="hr-desktop-title">{areaTitles.hr}</span>
          </>
        } actions={<SignOutButton compact />} />
        <main id="main-content" className="workspace-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
