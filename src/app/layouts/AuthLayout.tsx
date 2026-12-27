import type { ReactNode } from "react";
import { Outlet } from "react-router";
import { PortalBrand, PortalHeader } from "@/app/layouts/PortalHeader";

export function AuthLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="public-layout">
      <PortalHeader brand={<PortalBrand />} />
      <main id="main-content" className="public-main" tabIndex={-1}>
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
