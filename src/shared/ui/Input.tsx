import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

export function Input({ className, ref, ...props }: ComponentProps<"input">) {
  return <input {...props} ref={ref} className={cn("ui-control", className)} />;
}
