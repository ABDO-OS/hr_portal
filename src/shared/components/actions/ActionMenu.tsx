import { Ellipsis } from "lucide-react";
import { useRef, type ReactNode } from "react";

export function ActionMenu({ label, children }: {
  label: string;
  children: (close: () => void) => ReactNode;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  function close(restoreFocus = true) {
    if (disclosure.current?.open) {
      disclosure.current.open = false;
      if (restoreFocus) trigger.current?.focus();
    }
  }

  return (
    <details ref={disclosure} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close(false);
    }} onKeyDown={(event) => {
      if (event.key === "Escape" && disclosure.current?.open) {
        event.preventDefault();
        close();
      }
    }}>
      <summary ref={trigger} className="ui-button cursor-pointer list-none [&::-webkit-details-marker]:hidden"
        data-variant="secondary" data-size="icon" aria-label={label}>
        <Ellipsis aria-hidden="true" />
      </summary>
      <div className="mt-1 grid justify-items-start gap-1">{children(close)}</div>
    </details>
  );
}
