import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="page-heading">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="text-2xl leading-relaxed font-bold wrap-anywhere sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm leading-7 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
