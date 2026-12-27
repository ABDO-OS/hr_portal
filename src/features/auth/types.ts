export type Role = "employee" | "hr";

export type Credentials = {
  method: Role;
  identifier: string;
  password: string;
};

export type SessionIdentity = {
  userId: string;
  accessToken: string;
};

export type ActiveProfile =
  | { role: "employee"; userId: string; employeeId: string }
  | { role: "hr"; userId: string };

export type Denial = "missing" | "inactive" | "unlinked" | "forbidden";

export type AccountAccess =
  | { status: "authorized"; profile: ActiveProfile }
  | { status: "denied"; reason: Denial };

export type FailureKind = "credentials" | "expired" | "forbidden" | "temporary" | "limited" | "unexpected";

export type AuthFailure = { kind: FailureKind; code?: string };

export type AuthResult<T> = { ok: true; value: T } | { ok: false; error: AuthFailure };

export type AuthState = AccountAccess
  | { status: "checking"; operation: "session" | "signOut" }
  | { status: "signedOut"; expired: boolean }
  | { status: "unavailable"; reason: "configuration" | "temporary" | "limited" | "unexpected" }
  | { status: "signOutFailed" };

export interface AuthService {
  restore(): Promise<AuthResult<SessionIdentity | null>>;
  signIn(credentials: Credentials): Promise<AuthResult<SessionIdentity>>;
  verify(session: SessionIdentity, signal: AbortSignal): Promise<AuthResult<AccountAccess>>;
  signOut(): Promise<AuthResult<null>>;
  subscribe(listener: (session: SessionIdentity | null, revalidate: boolean) => void): () => void;
}
