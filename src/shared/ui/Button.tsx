import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/shared/lib/cn";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "default" | "icon";
  isLoading?: boolean;
};

export function Button({
  children,
  className,
  disabled,
  isLoading = false,
  ref,
  size = "default",
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={cn("ui-button", className)}
      data-variant={variant}
      data-size={size}
      aria-busy={isLoading || props["aria-busy"]}
      disabled={disabled || isLoading}
    >
      {isLoading && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
      {children}
    </button>
  );
}
