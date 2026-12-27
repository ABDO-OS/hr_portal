import { useRef, type ReactNode } from "react";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/Dialog";

export function ConfirmDialog({ title, description, confirmLabel, busy = false, error, onConfirm, onClose }: {
  title: string;
  description: string;
  confirmLabel: string;
  busy?: boolean;
  error?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef(document.activeElement);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent role="alertdialog" className="grid gap-4" closeDisabled={busy}
        onOpenAutoFocus={(event) => { event.preventDefault(); cancel.current?.focus(); }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
        }}>
        <DialogTitle className="min-h-10">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {error}
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" isLoading={busy} onClick={onConfirm}>{confirmLabel}</Button>
          <Button variant="secondary" disabled={busy} ref={cancel} onClick={onClose}>رجوع</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
