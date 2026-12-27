import { createHash, webcrypto } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthApi } from "@/features/auth/api/auth-api";
import { classifyAuthError } from "@/features/auth/api/auth-errors";
import { employeeLoginEmail } from "@/features/auth/api/employee-identifier";
import { readSupabaseConfig } from "@/shared/config/supabase";
import type { Database } from "@/shared/types/database";

const baseUrl = "https://portal-fixture.example.test";
const user = {
  id: "fixture-user-id",
  aud: "authenticated",
  app_metadata: {},
  user_metadata: { role: "hr" },
  created_at: "2026-01-01T00:00:00Z",
};
const token = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
  Buffer.from(JSON.stringify({ sub: user.id, exp: 2_000_000_000 })).toString("base64url"),
  "fixture",
].join(".");
const profile = { user_id: user.id, role: "employee", employee_id: "fixture-employee", is_active: true };
const identity = { userId: user.id, accessToken: token };
let fixtureNumber = 0;

function createClientFixture(profileResponse: object[], profileStatus = 200) {
  const requests = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const json = (body: object, status = 200) => new Response(JSON.stringify(body), {
      status, headers: { "Content-Type": "application/json" },
    });

    if (url.pathname === "/auth/v1/token") {
      return json({
        access_token: token, refresh_token: "fixture-refresh", token_type: "bearer",
        expires_in: 3600, user,
      });
    }
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname === "/rest/v1/profiles") {
      if (profileStatus === 403) return json({ code: "42501", message: "fixture SQL detail" }, 403);
      if (profileStatus === 503) return json({ code: "PGRST001", message: "fixture availability error" }, 503);
      return json(profileResponse);
    }
    throw new Error("Unexpected request in the auth transport fixture.");
  });

  const client = createClient<Database>(baseUrl, "sb_publishable_fixture", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `phase-02-fixture-${++fixtureNumber}`,
    },
    global: { fetch: requests },
  });

  return { api: createAuthApi(client), requests };
}

beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe("employee code transformation", () => {
  it.each([" 00Ab ", "00ab", "0Ab", " مـ001 "])("hashes the trimmed UTF-8 text %s exactly", async (code) => {
    const expected = createHash("sha256").update(code.trim(), "utf8").digest("hex");
    expect(await employeeLoginEmail(code)).toBe(`${expected}@employee-portal.invalid`);
  });
});

describe("Supabase auth client contract with a mocked HTTP transport", () => {
  it("verifies the auth user first and authorizes from the four protected profile fields", async () => {
    const { api, requests } = createClientFixture([profile]);
    expect(await api.signIn({ method: "employee", identifier: " 00Ab ", password: " fixture password " }))
      .toEqual({ ok: true, value: identity });
    expect(JSON.parse(String(requests.mock.calls[0]?.[1]?.body))).toMatchObject({
      email: createHash("sha256").update("00Ab", "utf8").digest("hex") + "@employee-portal.invalid",
      password: " fixture password ",
    });

    expect(await api.verify(identity, new AbortController().signal)).toEqual({
      ok: true,
      value: { status: "authorized", profile: { role: "employee", userId: user.id, employeeId: "fixture-employee" } },
    });

    const calls = requests.mock.calls.map(([input, init]) => ({
      url: new URL(input instanceof Request ? input.url : input),
      headers: new Headers(init?.headers),
    }));
    expect(calls.map(({ url }) => url.pathname)).toEqual(["/auth/v1/token", "/auth/v1/user", "/rest/v1/profiles"]);
    expect(calls[2]?.url.searchParams.get("select")).toBe("user_id,role,employee_id,is_active");
    expect(calls[2]?.url.searchParams.get("user_id")).toBe(`eq.${user.id}`);
    expect(calls[2]?.headers.get("Authorization")).toBe(`Bearer ${token}`);
  });

  it("passes the trimmed HR email to password auth", async () => {
    const { api, requests } = createClientFixture([]);
    await api.signIn({ method: "hr", identifier: " Fixture@example.test ", password: " fixture password " });
    expect(JSON.parse(String(requests.mock.calls[0]?.[1]?.body))).toMatchObject({
      email: "Fixture@example.test",
      password: " fixture password ",
    });
  });

  it.each([
    [[], "missing"],
    [[{ ...profile, is_active: false }], "inactive"],
    [[{ ...profile, employee_id: null }], "unlinked"],
    [[{ ...profile, role: "owner" }], "forbidden"],
    [[{ ...profile, user_id: "fixture-other-user" }], "forbidden"],
  ])("denies a missing or invalid profile (%j)", async (profiles, reason) => {
    const { api } = createClientFixture(profiles);
    expect(await api.verify(identity, new AbortController().signal))
      .toEqual({ ok: true, value: { status: "denied", reason } });
  });

  it("keeps a profile permission error separate from a temporary connection error", async () => {
    const { api } = createClientFixture([], 403);
    const access = await api.verify(identity, new AbortController().signal);
    expect(access).toEqual({ ok: false, error: { kind: "forbidden", code: "42501" } });
    const unavailable = createClientFixture([], 503);
    expect(await unavailable.api.verify(identity, new AbortController().signal))
      .toEqual({ ok: false, error: { kind: "temporary", code: "PGRST001" } });
    expect(unavailable.requests).toHaveBeenCalledTimes(2);
    expect(classifyAuthError({ name: "AuthRetryableFetchError" })).toMatchObject({ kind: "temporary" });
    expect(classifyAuthError({ code: "invalid_credentials", status: 400 })).toMatchObject({ kind: "credentials" });
    expect(classifyAuthError({ code: "PGRST301" }, 401)).toMatchObject({ kind: "expired" });
  });

  it("never queries a profile when the verified user differs from the session", async () => {
    const { api, requests } = createClientFixture([profile]);
    const access = await api.verify({ ...identity, userId: "fixture-other" }, new AbortController().signal);
    expect(access).toEqual({ ok: true, value: { status: "denied", reason: "forbidden" } });
    expect(requests).toHaveBeenCalledTimes(1);
  });
});

describe("public Supabase configuration", () => {
  const url = "https://ipstyqyyrujxraoswdxi.supabase.co";

  it("accepts the contract project and a publishable key", () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture" }))
      .toEqual({ url, publishableKey: "sb_publishable_fixture" });
  });

  it("rejects private keys and unexpected hosts and handles an empty public key", () => {
    expect(() => readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture" }))
      .toThrow("must be a Supabase publishable key");
    expect(() => readSupabaseConfig({ VITE_SUPABASE_URL: baseUrl })).toThrow("must match the Employee Portal");
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: "" })).toBeNull();
  });
});
