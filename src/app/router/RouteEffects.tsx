import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { messages } from "@/shared/config/messages";

export function RouteEffects() {
  const { pathname } = useLocation();
  const { state: { status } } = useAuth();
  const previous = useRef({ pathname, status });

  useEffect(() => {
    const heading = document.querySelector<HTMLElement>("main h1");
    const title = heading?.textContent;
    document.title = title ? `${title} | ${messages.portalName}` : messages.portalName;

    if (previous.current.pathname !== pathname || previous.current.status !== status) {
      heading?.focus();
      previous.current = { pathname, status };
    }
  }, [pathname, status]);

  return null;
}
