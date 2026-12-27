import { useRef, type ReactNode } from "react";
import { discardChangesMessage, useUnsavedChanges } from "@/shared/hooks/useUnsavedChanges";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/Dialog";

export function FormDialog({ title, description, dirty, busy, onClose, children }: {
  title: string;
  description: string;
  dirty: boolean;
  busy: boolean;
  onClose: () => void;
  children: (requestClose: () => void) => ReactNode;
}) {
  const opener = useRef(document.activeElement);
  useUnsavedChanges(dirty || busy);

  function requestClose() {
    if (!busy && (!dirty || window.confirm(discardChangesMessage))) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) requestClose(); }}>
      <DialogContent className="grid gap-4" closeDisabled={busy} onOpenAutoFocus={(event) => {
        const content = event.currentTarget;
        if (!(content instanceof HTMLElement)) return;
        const field = content.querySelector<HTMLElement>("input:not(:disabled), textarea:not(:disabled), [role=combobox]:not(:disabled)");
        if (field) {
          event.preventDefault();
          field.focus();
        }
      }} onCloseAutoFocus={(event) => {
        event.preventDefault();
        const target = opener.current instanceof HTMLElement && opener.current.isConnected
          ? opener.current : document.querySelector<HTMLElement>("main h1");
        target?.focus();
      }}>
        <DialogTitle className="min-h-10">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children(requestClose)}
      </DialogContent>
    </Dialog>
  );
}
