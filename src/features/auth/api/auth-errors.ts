import type { AuthFailure } from "@/features/auth/types";

const credentialCodes = new Set(["invalid_credentials", "email_not_confirmed", "user_banned"]);
const expiredCodes = new Set([
  "bad_jwt", "no_authorization", "session_expired", "session_not_found",
  "refresh_token_not_found", "refresh_token_already_used", "user_not_found", "PGRST301", "PGRST303",
]);

export function classifyAuthError(error: unknown, responseStatus?: number): AuthFailure {
  const details = typeof error === "object" && error !== null ? error : {};
  const code = "code" in details && typeof details.code === "string" ? details.code : undefined;
  const name = "name" in details ? details.name : undefined;
  const status = responseStatus ?? ("status" in details ? details.status : undefined);

  if (code && credentialCodes.has(code)) return { kind: "credentials", code };
  if (name === "AuthSessionMissingError" || status === 401 || (code && expiredCodes.has(code))) {
    return { kind: "expired", code };
  }
  if (code === "42501" || status === 403) return { kind: "forbidden", code };
  if (status === 429 || code === "over_request_rate_limit") return { kind: "limited", code };
  if (
    name === "AuthRetryableFetchError" || status === 0 || status === 408
    || (typeof status === "number" && status >= 500)
  ) {
    return { kind: "temporary", code };
  }

  return { kind: "unexpected", code };
}
