import { Navigate, Outlet } from "react-router";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { AuthStatus } from "@/features/auth/components/AuthStatus";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { Role } from "@/features/auth/types";

export function RequireRole({ role }: { role: Role }) {
  const { state } = useAuth();

  if (state.status === "signedOut") return <Navigate to="/login" replace />;
  if (state.status !== "authorized") return <AuthLayout><AuthStatus state={state} /></AuthLayout>;

  return state.profile.role === role ? <Outlet /> : <Navigate to="/403" replace />;
}
