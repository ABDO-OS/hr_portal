import { createContext, useContext, useSyncExternalStore } from "react";
import type { createAuthController } from "@/features/auth/session-controller";

export const AuthContext = createContext<ReturnType<typeof createAuthController> | null>(null);

export function useAuth() {
  const controller = useContext(AuthContext);
  if (!controller) throw new Error("AuthProvider is required.");

  return {
    state: useSyncExternalStore(controller.subscribe, controller.getSnapshot),
    signIn: controller.signIn,
    signOut: controller.signOut,
    retry: controller.retry,
  };
}
