import { describe, expect, it } from "vitest";
import { sessionCookieOptions } from "@/lib/supabase/session-persistence";

describe("remember me cookie persistence", () => {
  const persistent = { maxAge: 3600, expires: new Date("2099-01-01T00:00:00Z"), path: "/", secure: true, sameSite: "lax" };
  it("preserves provider persistence when selected", () => {
    expect(sessionCookieOptions(persistent, false)).toEqual(persistent);
  });
  it("removes expiration but preserves security attributes for session-only cookies", () => {
    expect(sessionCookieOptions(persistent, true)).toEqual({ path: "/", secure: true, sameSite: "lax" });
  });
  it("preserves deletion cookies after sign out and chunk removals", () => {
    const removal = { ...persistent, maxAge: 0 };
    expect(sessionCookieOptions(removal, true)).toEqual(removal);
    const expired = { path: "/", expires: new Date(0) };
    expect(sessionCookieOptions(expired, true)).toEqual(expired);
  });
});
