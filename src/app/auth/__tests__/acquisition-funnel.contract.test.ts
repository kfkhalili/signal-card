import { readFileSync } from "node:fs";
import path from "node:path";

const readSource = (relativePath: string) =>
  readFileSync(path.join(process.cwd(), relativePath), "utf8");

describe("acquisition funnel baseline contract", () => {
  it("routes public signup calls to the sign-up view", () => {
    const landing = readSource("src/app/page.tsx");
    const header = readSource("src/components/layout/Header.tsx");
    const demo = readSource("src/components/landing/DemoCardsGrid.tsx");
    const workflow = readSource(
      "src/components/landing/SyntheticWorkflow.tsx"
    );

    expect(landing).toContain('href="/auth#auth-sign-up"');
    expect(landing).toContain("Create a free account");
    expect(landing).toContain('href="#how-it-works"');
    expect(landing).toContain("See how it works");
    expect(landing).toContain('id="how-it-works"');
    expect(header).toContain('href="/auth#auth-sign-up"');
    expect(header).toContain('href="/auth#auth-sign-in"');
    expect(demo).toContain('router.push("/auth#auth-sign-up")');
    expect(workflow).toContain("Personalize Compass");
    expect(workflow).toContain("Inspect a candidate");
    expect(workflow).toContain("Save to Workspace");
    expect(workflow).toContain("not a recommendation");
    expect(workflow).toContain("<DemoCardsGrid />");
  });

  it("offers email/password and Google authentication", () => {
    const authForm = readSource("src/app/auth/AuthForm.tsx");

    expect(authForm).toContain("providers={['google']}");
    expect(authForm).toContain('email_label: "Email address"');
    expect(authForm).toContain('password_label: "Password"');
    expect(authForm).toContain('password_label: "Create a Password"');
  });

  it("sends authenticated landing visitors to Compass", () => {
    const landing = readSource("src/app/page.tsx");
    expect(landing).toContain('router.push("/compass")');
  });

  it("freezes pathname-only preservation for protected-route redirects", () => {
    const proxy = readSource("src/proxy.ts");

    expect(proxy).toContain('url.searchParams.set("next", pathname)');
    expect(proxy).toContain(
      'url.searchParams.set("message", "Please log in to access this page.")'
    );
  });

  it("wires each acquisition milestone to the real funnel surfaces", () => {
    const landing = readSource("src/app/page.tsx");
    const header = readSource("src/components/layout/Header.tsx");
    const demo = readSource("src/components/landing/DemoCardsGrid.tsx");
    const authForm = readSource("src/app/auth/AuthForm.tsx");
    const analyticsProvider = readSource(
      "src/components/providers/AcquisitionAnalytics.tsx"
    );

    expect(landing).toContain("ACQUISITION_EVENT_NAMES.signupCtaClicked");
    expect(header).toContain("ACQUISITION_EVENT_NAMES.signupCtaClicked");
    expect(demo).toContain("ACQUISITION_EVENT_NAMES.signupCtaClicked");
    expect(authForm).toContain("ACQUISITION_EVENT_NAMES.signupFormViewed");
    expect(authForm).toContain("markSignupSubmitted");
    expect(analyticsProvider).toContain("trackConfirmedAccount");
  });
});
