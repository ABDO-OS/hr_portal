import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { Input } from "@/shared/ui/Input";

export function SearchInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <div className="relative min-w-0">
      <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input {...props} type="search" className={cn("ps-9", className)} />
    </div>
  );
}
