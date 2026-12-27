import { useEffect } from "react";

export const discardChangesMessage = "لديك تغييرات غير محفوظة. هل تريد تجاهلها؟";

export function useUnsavedChanges(dirty: boolean, protectLinks = false) {
  useEffect(() => {
    if (!dirty) return;
    function preventUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function confirmNavigation(event: MouseEvent) {
      if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const next = new URL(link.href);
      if (next.origin !== location.origin || (next.pathname === location.pathname && next.search === location.search)) return;
      if (!window.confirm(discardChangesMessage)) event.preventDefault();
    }

    window.addEventListener("beforeunload", preventUnload);
    if (protectLinks) document.addEventListener("click", confirmNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", preventUnload);
      if (protectLinks) document.removeEventListener("click", confirmNavigation, true);
    };
  }, [dirty, protectLinks]);
}
