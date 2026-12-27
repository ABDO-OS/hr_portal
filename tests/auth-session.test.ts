import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createAuthController } from "@/features/auth/session-controller";
import type { AccountAccess, AuthResult, AuthService, SessionIdentity } from "@/features/auth/types";

const employee = { userId: "fixture-employee", accessToken: "fixture-token-a" };
const hr = { userId: "fixture-hr", accessToken: "fixture-token-b" };
const employeeAccess = {
  status: "authorized", profile: { userId: employee.userId, role: "employee", employeeId: "fixture-link" },
} as const;
const hrAccess = { status: "authorized", profile: { userId: hr.userId, role: "hr" } } as const;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function setup() {
  let listener: Parameters<AuthService["subscribe"]>[0] = () => undefined;
  const unsubscribe = vi.fn();
  const api = {
    restore: vi.fn<AuthService["restore"]>(),
    signIn: vi.fn<AuthService["signIn"]>(),
    signOut: vi.fn<AuthService["signOut"]>(),
    verify: vi.fn<AuthService["verify"]>(),
    subscribe: vi.fn<AuthService["subscribe"]>((callback) => {
      listener = callback;
      return unsubscribe;
    }),
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const clearCache = vi.fn(() => queryClient.clear());
  const controller = createAuthController(api, clearCache);

  return {
    api, controller, queryClient, clearCache, unsubscribe,
    emit: (next: SessionIdentity | null, force = false) => listener(next, force),
  };
}

describe("auth session coordination", () => {
  it("purges cache and ignores a delayed profile after an account switch", async () => {
    const { api, controller, emit, queryClient, unsubscribe } = setup();
    const previousProfile = deferred<AuthResult<AccountAccess>>();
    api.restore.mockResolvedValue({ ok: true, value: employee });
    api.verify.mockReturnValueOnce(previousProfile.promise).mockResolvedValue({ ok: true, value: hrAccess });
    const stop = controller.start();

    try {
      await vi.waitFor(() => expect(api.verify).toHaveBeenCalledOnce());
      const previousSignal = api.verify.mock.calls[0]?.[1];
      const cachedKey = ["fixture", employee.userId];
      queryClient.setQueryData(cachedKey, "fixture-private-cache");
      const inFlight = ["fixture-in-flight", employee.userId];
      let querySignal: AbortSignal | undefined;
      const previousQuery = queryClient.fetchQuery({
        queryKey: inFlight,
        queryFn: ({ signal }) => {
          querySignal = signal;
          return deferred<string>().promise;
        },
      }).catch(() => undefined);

      emit(hr);
      expect(controller.getSnapshot()).toEqual({ status: "checking", operation: "session" });
      expect(queryClient.getQueryData(cachedKey)).toBeUndefined();
      expect(querySignal?.aborted).toBe(true);
      expect(previousSignal?.aborted).toBe(true);
      await previousQuery;
      await vi.waitFor(() => expect(controller.getSnapshot()).toEqual(hrAccess));

      previousProfile.resolve({ ok: true, value: employeeAccess });
      await previousProfile.promise;
      expect(controller.getSnapshot()).toEqual(hrAccess);
    } finally {
      stop?.();
    }

    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("discards an old restore result when an auth event arrives first", async () => {
    const { api, controller, emit } = setup();
    const restore = deferred<AuthResult<SessionIdentity | null>>();
    api.restore.mockReturnValue(restore.promise);
    api.verify.mockResolvedValue({ ok: true, value: hrAccess });
    const stop = controller.start();

    try {
      emit(hr);
      await vi.waitFor(() => expect(controller.getSnapshot()).toEqual(hrAccess));
      restore.resolve({ ok: true, value: employee });
      await restore.promise;
      expect(controller.getSnapshot()).toEqual(hrAccess);
      expect(api.verify).toHaveBeenCalledOnce();
    } finally {
      stop?.();
    }
  });

  it("clears cache and revalidates a renewed token for the same account", async () => {
    const { api, controller, emit, queryClient } = setup();
    const renewed = { ...employee, accessToken: "fixture-token-renewed" };
    api.restore.mockResolvedValue({ ok: true, value: employee });
    api.verify.mockResolvedValueOnce({ ok: true, value: employeeAccess })
      .mockResolvedValueOnce({ ok: true, value: { status: "denied", reason: "inactive" } });
    const stop = controller.start();

    try {
      await vi.waitFor(() => expect(controller.getSnapshot()).toEqual(employeeAccess));
      const key = ["fixture", employee.userId];
      queryClient.setQueryData(key, "fixture-value");

      emit(employee);
      expect(api.verify).toHaveBeenCalledOnce();
      expect(queryClient.getQueryData(key)).toBe("fixture-value");

      emit(renewed);
      expect(queryClient.getQueryData(key)).toBeUndefined();
      expect(controller.getSnapshot()).toMatchObject({ status: "checking" });
      await vi.waitFor(() => expect(controller.getSnapshot()).toEqual({ status: "denied", reason: "inactive" }));
    } finally {
      stop?.();
    }
  });

  it("clears access and cache on session loss from another tab", async () => {
    const { api, controller, emit, queryClient } = setup();
    api.restore.mockResolvedValue({ ok: true, value: employee });
    api.verify.mockResolvedValue({ ok: true, value: employeeAccess });
    const stop = controller.start();

    try {
      await vi.waitFor(() => expect(controller.getSnapshot()).toEqual(employeeAccess));
      const key = ["fixture", employee.userId];
      queryClient.setQueryData(key, "fixture-value");
      emit(null);
      expect(controller.getSnapshot()).toEqual({ status: "signedOut", expired: true });
      expect(queryClient.getQueryData(key)).toBeUndefined();
    } finally {
      stop?.();
    }
  });
});
