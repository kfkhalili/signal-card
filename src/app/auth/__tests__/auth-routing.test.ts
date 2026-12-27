/** @jest-environment node */
import { NextRequest } from "next/server";
import { GET as callback } from "../callback/route";
import { GET as confirm } from "../confirm/route";
import { proxy } from "@/proxy";

const mockExchange = jest.fn();
const mockVerify = jest.fn();
const mockProfile = jest.fn();
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({ auth: { exchangeCodeForSession: mockExchange } }),
  createSupabaseRouteHandlerClient: () => ({ auth: { verifyOtp: mockVerify } }),
}));
jest.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "test" } } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: mockProfile }) }) }),
  }),
}));

const origin = "https://example.test";
beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
  mockExchange.mockResolvedValue({ error: null });
  mockVerify.mockResolvedValue({ error: null });
  mockProfile.mockResolvedValue({ data: { is_profile_complete: false } });
});

it.each([
  ["", "/compass"],
  ["/workspace", "/workspace"],
  ["/symbol/BRK.B", "/symbol/BRK.B"],
  ["/workspace/TEST/profile", "/workspace/TEST/profile"],
  ["/auth/complete-profile", "/compass"],
  ["//other.test", "/compass"],
  ["javascript:alert(1)", "/compass"],
  ["/symbol/..", "/compass"],
  ["/symbol/%2Foutside", "/compass"],
])("preserves safe destinations through auth and the profile gate (%s)", async (next, expected) => {
  const suffix = next ? "&next=" + encodeURIComponent(next) : "";
  const oauth = await callback(new NextRequest(origin + "/auth/callback?code=abc" + suffix));
  const email = await confirm(new NextRequest(origin + "/auth/confirm?token_hash=def&type=signup" + suffix));
  expect(mockExchange).toHaveBeenCalledWith("abc");
  expect(mockVerify).toHaveBeenCalledWith({ token_hash: "def", type: "signup" });
  for (const response of [oauth, email]) {
    const location = response.headers.get("location");
    expect(location).toBe(origin + expected);
    const gated = await proxy(new NextRequest(location!));
    const profile = new URL(gated.headers.get("location")!);
    expect(profile.pathname).toBe("/auth/complete-profile");
    expect(profile.searchParams.get("next")).toBe(expected);
    expect((await proxy(new NextRequest(profile))).headers.get("location")).toBeNull();
  }
});

it("allows completed profiles through and rejects failed callbacks without forwarding secrets", async () => {
  mockProfile.mockResolvedValue({ data: { is_profile_complete: true } });
  expect((await proxy(new NextRequest(origin + "/workspace"))).headers.get("location")).toBeNull();
  mockVerify.mockResolvedValue({ error: true });
  mockExchange.mockResolvedValue({ error: { message: "invalid" } });
  const oauth = await callback(new NextRequest(origin + "/auth/callback?code=abc"));
  const email = await confirm(new NextRequest(origin + "/auth/confirm?type=signup&token_hash=def"));
  for (const response of [oauth, email]) {
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/auth/auth-error");
    expect(location.searchParams.has("code")).toBe(false);
    expect(location.searchParams.has("token_hash")).toBe(false);
  }
});
