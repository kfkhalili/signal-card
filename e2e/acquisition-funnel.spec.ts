import { expect, test } from "@playwright/test";

const viewports = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const relativeLuminance = ([red, green, blue]: number[]) =>
  [red, green, blue]
    .map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
    })
    .reduce(
      (sum, channel, index) =>
        sum + channel * [0.2126, 0.7152, 0.0722][index],
      0
    );

const contrastRatio = (foreground: string, background: string) => {
  const parseRgb = (value: string) =>
    (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const luminances = [
    relativeLuminance(parseRgb(foreground)),
    relativeLuminance(parseRgb(background)),
  ].sort((left, right) => right - left);

  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
};

test.describe("unauthenticated acquisition baseline", () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  for (const viewport of viewports) {
    test(`${viewport.name} landing and signup entry points`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");

      const main = page.locator("main");
      await expect(
        main.getByRole("heading", { name: "Find Overlooked Companies" })
      ).toBeVisible();
      await expect(
        main.getByRole("heading", { name: "Inspect the Evidence" })
      ).toBeVisible();
      await expect(
        main.getByText(
          "Synthetic product preview — fictional company and illustrative values, not current market data."
        )
      ).toBeVisible();

      const signup = main.getByRole("link", {
        name: "Create a free account",
        exact: true,
      });
      await expect(signup).toHaveAttribute("href", "/auth#auth-sign-up");

      const howItWorks = main.getByRole("link", {
        name: "See how it works",
        exact: true,
      });
      await expect(howItWorks).toHaveAttribute("href", "#how-it-works");

      for (const callToAction of [signup, howItWorks]) {
        const callToActionBox = await callToAction.boundingBox();
        expect(callToActionBox).not.toBeNull();
        expect(callToActionBox!.height).toBeGreaterThanOrEqual(44);
        expect(callToActionBox!.x).toBeGreaterThanOrEqual(0);
        expect(
          callToActionBox!.x + callToActionBox!.width
        ).toBeLessThanOrEqual(viewport.width);

        const colors = await callToAction.evaluate((element) => {
          const style = window.getComputedStyle(element);
          return {
            foreground: style.color,
            background: style.backgroundColor,
          };
        });
        expect(
          contrastRatio(colors.foreground, colors.background)
        ).toBeGreaterThanOrEqual(4.5);
      }

      for (const rangeLabel of ["Interact with 52W Low", "Interact with 52W High"]) {
        const control = main.getByRole("button", {
          name: rangeLabel,
          exact: true,
        });
        const controlBox = await control.boundingBox();
        expect(controlBox).not.toBeNull();
        expect(controlBox!.height).toBeGreaterThanOrEqual(44);
        expect(controlBox!.width).toBeGreaterThanOrEqual(44);
      }

      await howItWorks.click();
      await expect(page).toHaveURL(/\/#how-it-works$/);
      await expect(
        main.getByRole("heading", { name: "See how Tickered works" })
      ).toBeVisible();

      const workflow = main.getByRole("list", {
        name: "Three-step research workflow",
      });
      await expect(workflow.getByRole("listitem")).toHaveCount(3);
      await expect(
        workflow.getByRole("heading", { name: "Personalize Compass" })
      ).toBeVisible();
      await expect(
        workflow.getByRole("heading", { name: "Inspect a candidate" })
      ).toBeVisible();
      await expect(
        workflow.getByRole("heading", { name: "Save to Workspace" })
      ).toBeVisible();
      await expect(
        workflow.getByText(
          "The result is a research lead, not a recommendation.",
          { exact: false }
        )
      ).toBeVisible();
      await expect(
        main.getByLabel("Interactive synthetic evidence preview")
      ).toBeVisible();

      const acceptAnalytics = page.getByRole("button", {
        name: "Accept analytics",
      });
      const declineAnalytics = page.getByRole("button", {
        name: "Decline analytics",
      });
      await expect(acceptAnalytics).toBeVisible();
      await expect(declineAnalytics).toBeVisible();

      const declineBox = await declineAnalytics.boundingBox();
      expect(declineBox).not.toBeNull();
      expect(declineBox!.x + declineBox!.width).toBeLessThanOrEqual(
        viewport.width
      );

      await declineAnalytics.click();
      await expect(acceptAnalytics).not.toBeVisible();
      expect(
        await page.evaluate(() =>
          window.localStorage.getItem(
            "tickered_acquisition_analytics_consent_v1"
          )
        )
      ).toBe("false");

      await page.goto("/auth#auth-sign-up");
      await expect(
        page.getByRole("button", { name: "Sign in with Google", exact: true })
      ).toBeVisible();
      await expect(page.getByLabel("Email address")).toBeVisible();
      await expect(page.getByLabel("Create a Password")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign up", exact: true })
      ).toBeVisible();
    });
  }

  for (const protectedPath of ["/compass", "/symbol", "/symbol/DEMO", "/workspace"]) {
    test(`${protectedPath} redirects to auth and preserves its pathname`, async ({
      page,
    }) => {
      await page.goto(`${protectedPath}?source=baseline`);

      await expect(page).toHaveURL(/\/auth\?/);
      const redirectedUrl = new URL(page.url());
      expect(redirectedUrl.searchParams.get("next")).toBe(protectedPath);
      expect(redirectedUrl.searchParams.get("message")).toBe(
        "Please log in to access this page."
      );
    });
  }
});
