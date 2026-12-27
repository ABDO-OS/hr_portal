import type { ComponentProps } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { messages } from "@/shared/config/messages";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/Button";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  placement?: "center" | "start";
  closeDisabled?: boolean;
};

export function DialogContent({ children, placement = "center", closeDisabled = false, className, ...props }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay" />
      <DialogPrimitive.Content
        className={cn("dialog-content", className)}
        data-placement={placement}
        {...props}
      >
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className="dialog-close" aria-label={messages.close} disabled={closeDisabled}>
            <X aria-hidden="true" />
          </Button>
        </DialogClose>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("pe-12 text-xl font-bold", className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-sm leading-7 text-muted-foreground", className)} {...props} />;
}
