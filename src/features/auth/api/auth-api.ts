import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { classifyAuthError } from "@/features/auth/api/auth-errors";
import { employeeLoginEmail } from "@/features/auth/api/employee-identifier";
import type { AccountAccess, AuthService, SessionIdentity } from "@/features/auth/types";
import { supabase } from "@/shared/lib/supabase";
import type { Database } from "@/shared/types/database";

type ProfileRow = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "user_id" | "role" | "employee_id" | "is_active"
>;

function getIdentity(session: Session): SessionIdentity {
  return { userId: session.user.id, accessToken: session.access_token };
}

function getAccountAccess(userId: string, profile: ProfileRow | null): AccountAccess {
  if (!profile) return { status: "denied", reason: "missing" };
  if (profile.user_id !== userId) return { status: "denied", reason: "forbidden" };
  if (profile.is_active !== true) return { status: "denied", reason: "inactive" };

  if (profile.role === "hr") return { status: "authorized", profile: { userId, role: "hr" } };
  if (profile.role !== "employee") return { status: "denied", reason: "forbidden" };
  if (!profile.employee_id) return { status: "denied", reason: "unlinked" };

  return {
    status: "authorized",
    profile: { userId, role: "employee", employeeId: profile.employee_id },
  };
}

export function createAuthApi(client: SupabaseClient<Database>): AuthService {
  return {
    async restore() {
      const { data, error } = await client.auth.getSession();
      if (error) return { ok: false, error: classifyAuthError(error) };

      return { ok: true, value: data.session ? getIdentity(data.session) : null };
    },

    async signIn({ method, identifier, password }) {
      const email = method === "employee" ? await employeeLoginEmail(identifier) : identifier.trim();
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: classifyAuthError(error) };
      if (!data.session) return { ok: false, error: { kind: "unexpected" } };

      return { ok: true, value: getIdentity(data.session) };
    },

    async verify(session, signal) {
      const { data: { user }, error: userError } = await client.auth.getUser(session.accessToken);
      if (userError) return { ok: false, error: classifyAuthError(userError) };
      if (!user || user.id !== session.userId || user.is_anonymous) {
        return { ok: true, value: { status: "denied", reason: "forbidden" } };
      }

      signal.throwIfAborted();
      const { data, error, status } = await client.from("profiles")
        .select("user_id,role,employee_id,is_active")
        .eq("user_id", user.id)
        .setHeader("Authorization", `Bearer ${session.accessToken}`)
        .abortSignal(signal)
        .retry(false)
        .maybeSingle();

      if (error) return { ok: false, error: classifyAuthError(error, status) };
      return { ok: true, value: getAccountAccess(user.id, data) };
    },

    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      return error ? { ok: false, error: classifyAuthError(error) } : { ok: true, value: null };
    },

    subscribe(listener) {
      const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
        if (event !== "INITIAL_SESSION") {
          listener(session ? getIdentity(session) : null, event === "USER_UPDATED");
        }
      });

      return () => subscription.unsubscribe();
    },
  };
}

export const authApi = supabase && createAuthApi(supabase);
