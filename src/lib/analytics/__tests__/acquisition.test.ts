const mockPosthog = {
  init: jest.fn(),
  opt_in_capturing: jest.fn(),
  opt_out_capturing: jest.fn(),
  capture: jest.fn(),
  identify: jest.fn(),
  reset: jest.fn(),
};
const mockUser = {
  id: "00000000-0000-4000-8000-000000000008",
  app_metadata: { provider: "email" },
  email_confirmed_at: new Date().toISOString(),
};

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, isLoading: false }),
}));

jest.mock("posthog-js", () => ({
  __esModule: true,
  default: mockPosthog,
}));

import {
  ACQUISITION_EVENT_NAMES,
  trackConfirmedAccount,
  getDeviceClass,
  getPathGroup,
  identifyAcquisitionUser,
  markSignupSubmitted,
  optOutAcquisitionAnalytics,
  trackAcquisitionEvent,
  trackFirstResearchAction,
  trackSevenDayReturn,
} from "@/lib/analytics/acquisition";
import { writeAnalyticsConsent } from "@/lib/analytics/consent";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useResearchView } from "@/hooks/useResearchView";

const forbiddenPropertyNames = new Set([
  "email",
  "name",
  "symbol",
  "ticker",
  "company",
  "price",
  "financial_value",
  "provider_payload",
  "portfolio",
  "research",
  "$current_url",
  "$pathname",
  "$referrer",
]);

describe("acquisition analytics", () => {
  const originalToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

  beforeAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_test_token";
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = originalToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/?utm_source=search&utm_medium=cpc");
  });

  it("reduces routes and devices to non-sensitive categories", () => {
    expect(getPathGroup("/symbol/SECRET")).toBe("company_research");
    expect(getPathGroup("/compass")).toBe("compass");
    expect(getPathGroup("/unknown/details")).toBe("other");
    expect(getDeviceClass(390)).toBe("mobile");
    expect(getDeviceClass(768)).toBe("tablet");
    expect(getDeviceClass(1440)).toBe("desktop");
  });

  it("fails closed before consent", async () => {
    const captured = await trackAcquisitionEvent(
      ACQUISITION_EVENT_NAMES.qualifiedLandingVisit,
      {}
    );

    expect(captured).toBe(false);
    expect(mockPosthog.capture).not.toHaveBeenCalled();
  });

  it("captures the complete signup-to-activation funnel once without sensitive properties", async () => {
    writeAnalyticsConsent("accepted");

    await trackAcquisitionEvent(
      ACQUISITION_EVENT_NAMES.qualifiedLandingVisit,
      {}
    );
    await trackAcquisitionEvent(
      ACQUISITION_EVENT_NAMES.signupCtaClicked,
      { cta_location: "hero" }
    );
    await trackAcquisitionEvent(
      ACQUISITION_EVENT_NAMES.signupFormViewed,
      {}
    );
    await markSignupSubmitted("email");
    const id = "00000000-0000-4000-8000-000000000001";
    const user = { ...mockUser, id };
    await trackConfirmedAccount(user);
    await trackAcquisitionEvent(
      ACQUISITION_EVENT_NAMES.firstCompassView,
      {}
    );
    await trackFirstResearchAction(user, "company_opened");
    await trackFirstResearchAction(user, "workspace_added");

    const capturedNames = mockPosthog.capture.mock.calls.map(([name]) => name);
    expect(capturedNames).toEqual([
      ACQUISITION_EVENT_NAMES.qualifiedLandingVisit,
      ACQUISITION_EVENT_NAMES.signupCtaClicked,
      ACQUISITION_EVENT_NAMES.signupFormViewed,
      ACQUISITION_EVENT_NAMES.signupSubmitted,
      ACQUISITION_EVENT_NAMES.accountConfirmed,
      ACQUISITION_EVENT_NAMES.firstCompassView,
      ACQUISITION_EVENT_NAMES.firstResearchAction,
    ]);

    for (const [, properties] of mockPosthog.capture.mock.calls) {
      expect(Object.keys(properties)).toEqual(
        expect.arrayContaining([
          "schema_version",
          "device_class",
          "path_group",
          "acquisition_source",
          "acquisition_medium",
        ])
      );
      for (const property of Object.keys(properties)) {
        expect(forbiddenPropertyNames).not.toContain(property);
      }
    }
  });

  it("uses a recent verified account without a signup click and ignores older or unconfirmed accounts", async () => {
    const now = new Date().toISOString();
    const user = {
      id: "00000000-0000-4000-8000-000000000004",
      app_metadata: { provider: "google" },
      email_confirmed_at: now,
    };
    expect(await trackConfirmedAccount(user)).toBe(false);
    expect(await trackFirstResearchAction(user, "workspace_added")).toBe(false);
    expect(mockPosthog.capture).not.toHaveBeenCalled();
    writeAnalyticsConsent("accepted");
    expect(await trackConfirmedAccount(user)).toBe(true);
    expect(await trackConfirmedAccount(user)).toBe(false);
    expect(mockPosthog.capture).toHaveBeenCalledWith(
      ACQUISITION_EVENT_NAMES.accountConfirmed, expect.objectContaining({ auth_method: "google" })
    );
    const other = { ...user, id: "00000000-0000-4000-8000-000000000005", email_confirmed_at: "2020-01-01" };
    await markSignupSubmitted("google");
    expect(await trackConfirmedAccount(other)).toBe(false);
    expect(await trackConfirmedAccount({ ...other, email_confirmed_at: undefined })).toBe(false);
    expect(await trackFirstResearchAction(null, "workspace_added")).toBe(false);
    expect(await trackFirstResearchAction(other, "workspace_added")).toBe(true);
    expect(mockPosthog.capture).toHaveBeenLastCalledWith(
      ACQUISITION_EVENT_NAMES.firstResearchAction,
      expect.objectContaining({ within_24h_of_confirmation: false })
    );
  });

  it("waits for loaded results and consent, then orders confirmation before views", async () => {
    const { rerender } = renderHook(
      ({ view, ready }: { view: "compass" | "company"; ready: boolean }) =>
        useResearchView(view, ready),
      { initialProps: { view: "compass" as "compass" | "company", ready: false } }
    );
    rerender({ view: "compass", ready: true });
    expect(mockPosthog.capture).not.toHaveBeenCalled();
    await act(async () => { writeAnalyticsConsent("accepted"); });
    await waitFor(() => expect(mockPosthog.capture).toHaveBeenCalledTimes(2));
    rerender({ view: "company", ready: false });
    expect(mockPosthog.capture).toHaveBeenCalledTimes(2);
    rerender({ view: "company", ready: true });
    await waitFor(() => expect(mockPosthog.capture).toHaveBeenCalledTimes(3));
    expect(mockPosthog.capture.mock.calls.map(([name]) => name)).toEqual([
      ACQUISITION_EVENT_NAMES.accountConfirmed,
      ACQUISITION_EVENT_NAMES.firstCompassView,
      ACQUISITION_EVENT_NAMES.firstResearchAction,
    ]);
    expect(mockPosthog.capture.mock.calls[2][1]).toMatchObject({
      research_action: "company_opened", schema_version: "ua0.2-v2", within_24h_of_confirmation: true,
    });
  });

  it("only identifies a valid opaque account id", async () => {
    writeAnalyticsConsent("accepted");

    expect(await identifyAcquisitionUser("person@example.com")).toBe(false);
    expect(
      await identifyAcquisitionUser("00000000-0000-4000-8000-000000000002")
    ).toBe(true);
    expect(mockPosthog.identify).toHaveBeenCalledTimes(1);
    expect(mockPosthog.identify).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000002"
    );
  });

  it("resumes capture after consent is withdrawn and granted again", async () => {
    writeAnalyticsConsent("declined");
    await optOutAcquisitionAnalytics();
    writeAnalyticsConsent("accepted");

    expect(
      await trackAcquisitionEvent(
        ACQUISITION_EVENT_NAMES.signupFormViewed,
        {}
      )
    ).toBe(true);
    expect(mockPosthog.opt_in_capturing).toHaveBeenCalledTimes(1);
    expect(mockPosthog.capture).toHaveBeenCalledWith(
      ACQUISITION_EVENT_NAMES.signupFormViewed,
      expect.any(Object)
    );
  });

  it("emits the seven-day return once after the waiting period", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-10-01T00:00:00Z"));
    writeAnalyticsConsent("accepted");
    await markSignupSubmitted("google");
    await trackConfirmedAccount({
      id: "00000000-0000-4000-8000-000000000003",
      email_confirmed_at: new Date().toISOString(),
      app_metadata: { provider: "google" },
    });

    expect(
      await trackSevenDayReturn("00000000-0000-4000-8000-000000000003")
    ).toBe(false);
    jest.setSystemTime(new Date("2026-10-09T00:00:00Z"));
    expect(
      await trackSevenDayReturn("00000000-0000-4000-8000-000000000003")
    ).toBe(true);
    expect(
      await trackSevenDayReturn("00000000-0000-4000-8000-000000000003")
    ).toBe(false);
    expect(
      mockPosthog.capture.mock.calls.filter(
        ([name]) => name === ACQUISITION_EVENT_NAMES.sevenDayReturn
      )
    ).toHaveLength(1);

    jest.useRealTimers();
  });
});
