import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { authApi } from "@/features/auth/api/auth-api";
import { AuthContext } from "@/features/auth/hooks/useAuth";
import { createAuthController } from "@/features/auth/session-controller";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  }));
  const [controller] = useState(() => createAuthController(authApi, () => queryClient.clear()));
  useEffect(() => controller.start(), [controller]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={controller}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  );
}
