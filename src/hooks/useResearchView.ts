"use client";

import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  ACQUISITION_EVENT_NAMES,
  trackAcquisitionEvent,
  trackConfirmedAccount,
  trackFirstResearchAction,
} from "@/lib/analytics/acquisition";
import { ANALYTICS_CONSENT_CHANGED_EVENT, readAnalyticsConsent } from "@/lib/analytics/consent";

// Only mounted, usable results count. Consent may arrive after the data.
export function useResearchView(view: "compass" | "company", ready: boolean) {
  const { user, isLoading } = useAuth();
  useEffect(() => {
    if (!ready || isLoading || !user) return;
    let active = true;
    const capture = async () => {
      if (readAnalyticsConsent() !== "accepted") return;
      await trackConfirmedAccount(user);
      if (!active) return;
      if (view === "compass") {
        await trackAcquisitionEvent(ACQUISITION_EVENT_NAMES.firstCompassView, {});
      } else {
        await trackFirstResearchAction(user, "company_opened");
      }
    };
    void capture();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, capture);
    return () => {
      active = false;
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, capture);
    };
  }, [isLoading, ready, user, view]);
}
