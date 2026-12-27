import type { ReactNode } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { Link } from "react-router";
import { ThemeToggle } from "@/app/layouts/ThemeToggle";
import { messages } from "@/shared/config/messages";

export function PortalBrand({ subtitle }: { subtitle?: string }) {
  return (
    <Link to="/login" className="portal-brand">
      <span className="portal-mark">
        <BriefcaseBusiness aria-hidden="true" className="size-5" />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-sm font-bold sm:text-base">{messages.portalName}</span>
        {subtitle && <span className="text-xs text-muted-foreground">{subtitle}</span>}
      </span>
    </Link>
  );
}

type PortalHeaderProps = {
  brand: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
};

export function PortalHeader({ brand, children, actions }: PortalHeaderProps) {
  return (
    <header className="portal-header">
      <div className="header-content">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">{brand}</div>
        {children}
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          {actions}
        </div>
      </div>
    </header>
  );
}
