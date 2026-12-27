import { classifyAuthError } from "@/features/auth/api/auth-errors";
import type { AuthFailure, AuthService, AuthState, Credentials, FailureKind, SessionIdentity } from "@/features/auth/types";

const revalidationInterval = 60_000;

export function createAuthController(api: AuthService | null, clearCache: () => void) {
  let state: AuthState = api
    ? { status: "checking", operation: "session" }
    : { status: "unavailable", reason: "configuration" };
  let session: SessionIdentity | null | undefined;
  let work: AbortController | undefined;
  let running = false;
  let lifecycle = 0;
  let signingIn = false;
  let signingOut = false;
  let verifiedAt = 0;
  const listeners = new Set<() => void>();

  function publish(next: AuthState) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  function startCheck() {
    work?.abort();
    work = new AbortController();
    publish({ status: "checking", operation: "session" });
    return work.signal;
  }

  function reportFailure(error: AuthFailure) {
    switch (error.kind) {
      case "expired":
        clearCache();
        publish({ status: "signedOut", expired: true });
        break;
      case "credentials":
      case "forbidden":
        clearCache();
        publish({ status: "denied", reason: "forbidden" });
        break;
      default:
        publish({ status: "unavailable", reason: error.kind });
    }
  }

  async function verify(identity: SessionIdentity, signal: AbortSignal) {
    if (!api || signal.aborted) return;
    try {
      const result = await api.verify(identity, signal);
      if (signal.aborted) return;

      if (result.ok) {
        verifiedAt = Date.now();
        publish(result.value);
      } else {
        reportFailure(result.error);
      }
    } catch (error) {
      if (!signal.aborted) reportFailure(classifyAuthError(error));
    }
  }

  function acceptSession(next: SessionIdentity | null, force = false) {
    if (!running || signingOut || (state.status === "signOutFailed" && next)) return;

    const previous = session;
    const unchanged = previous === next || Boolean(
      previous && next && previous.userId === next.userId && previous.accessToken === next.accessToken,
    );
    const needsRecheck = state.status === "authorized" && Date.now() - verifiedAt >= revalidationInterval;
    if (unchanged && !force && !needsRecheck) return;

    session = next;
    clearCache();

    if (!next) {
      work?.abort();
      publish({ status: "signedOut", expired: Boolean(previous) && state.status !== "signOutFailed" });
      return;
    }

    const signal = startCheck();
    // Supabase can hold its auth lock while it emits events. Defer SDK work until the callback has returned.
    const timer = setTimeout(() => void verify(next, signal), 0);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  }

  async function restore(signal: AbortSignal) {
    if (!api || signal.aborted) return;
    try {
      const result = await api.restore();
      if (signal.aborted) return;
      if (result.ok) acceptSession(result.value, true);
      else reportFailure(result.error);
    } catch (error) {
      if (!signal.aborted) reportFailure(classifyAuthError(error));
    }
  }

  function start() {
    if (!api) return undefined;
    running = true;
    lifecycle += 1;
    const signal = startCheck();
    const unsubscribe = api.subscribe(acceptSession);
    void restore(signal);

    return () => {
      running = false;
      work?.abort();
      unsubscribe();
      session = undefined;
      signingIn = false;
      signingOut = false;
      verifiedAt = 0;
      clearCache();
    };
  }

  function retry() {
    if (!running || state.status !== "unavailable") return;
    if (session) acceptSession(session, true);
    else void restore(startCheck());
  }

  async function signIn(credentials: Credentials): Promise<FailureKind | undefined> {
    if (!api || !running || signingIn || state.status !== "signedOut") return;
    signingIn = true;
    const startedIn = lifecycle;
    const previous = session;
    try {
      const result = await api.signIn(credentials);
      if (!result.ok) return result.error.kind;
      if (running && startedIn === lifecycle && session === previous) {
        acceptSession(result.value);
      }
    } catch (error) {
      return classifyAuthError(error).kind;
    } finally {
      if (startedIn === lifecycle) signingIn = false;
    }
  }

  async function signOut() {
    if (!api || !running || signingOut) return;
    signingOut = true;
    const startedIn = lifecycle;
    work?.abort();
    clearCache();
    publish({ status: "checking", operation: "signOut" });

    try {
      const result = await api.signOut();
      if (!running || startedIn !== lifecycle) return;
      if (result.ok) {
        session = null;
        publish({ status: "signedOut", expired: false });
      } else {
        publish({ status: "signOutFailed" });
      }
    } catch {
      if (running && startedIn === lifecycle) publish({ status: "signOutFailed" });
    } finally {
      if (startedIn === lifecycle) signingOut = false;
    }
  }

  return {
    start,
    retry,
    signIn,
    signOut,
    getSnapshot: () => state,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
  };
}
