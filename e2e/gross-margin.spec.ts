import { expect, test, type Page } from "@playwright/test";

const storybook = process.env.STORYBOOK_URL || "http://localhost:6006";
const story = storybook + "/iframe.html?id=symbol-grossmargin--example&viewMode=story";
const storageKey = "tickered:gross-margin:v1:demo";
const prices = "Unit selling prices for the same products in both years";
const mix = "Sales and gross margin by product in both years";
const uncertain = "They could have stayed the same.";
const guided = ["40%", "50%", "Up 10 percentage points", uncertain, prices];
const review = ["25%", "35%", "Up 10 percentage points", uncertain, mix];

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function complete(page: Page, answers: string[]) {
  const dialog = page.getByRole("dialog");
  for (const [i, answer] of answers.entries()) {
    await expect(dialog).toContainText(`Question ${i + 1} of 5`);
    const options = dialog.getByRole("group").getByRole("button");
    await expect(options).toHaveCount(4);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await button(page, answer).click();
    await expect(options).toHaveCount(0);
    await expect(dialog.getByText(/^(Correct|Not quite) ·/)).toContainText(answer);
    await button(page, i === 4 ? "See results" : "Next question").click();
  }
}

test("keyboard users see feedback before continuing, can retry and return to the original company", async ({ page }) => {
  await page.goto(story);
  const trigger = button(page, "Try an example");
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Guided example · Company A");
  await expect(dialog).toContainText("Question 1 of 5");
  await expect(dialog).not.toContainText("Did A have to raise");
  // Focus starts on the case and question so the figures are read before the choices.
  await page.keyboard.press("Tab");
  await expect(button(page, "60%")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("share spent on cost of sales");
  await expect(dialog).toContainText("Correct answer · 40%");
  await expect(dialog).toContainText("($100 − $60) ÷ $100 = 40%");
  await page.keyboard.press("Tab");
  await expect(button(page, "Next question")).toBeFocused();
  await page.keyboard.press("Enter");
  for (const [index, response] of guided.slice(1).entries()) {
    await expect(dialog).toContainText(`Question ${index + 2} of 5`);
    const target = button(page, response);
    for (let tab = 0; tab < 4; tab++) {
      await page.keyboard.press("Tab");
      if (await target.evaluate(el => document.activeElement === el)) break;
    }
    await expect(target).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toContainText("Correct · " + response);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
  }
  await expect(dialog).toContainText("Guided example · 4 of 5 correct");
  await dialog.getByText("How can product mix change the margin?").click();
  await expect(dialog).toContainText("3 × 20¢");
  await button(page, "Try another company").click();
  await expect(dialog).toContainText("Company B");
  await complete(page, ["40%", "35%", "Down 5 percentage points", uncertain, mix]);
  await expect(dialog).toContainText("Practice · 5 of 5 correct");
  await button(page, "Try another company").click();
  await expect(dialog).toContainText("Company C");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByText("27.5%")).toBeVisible();
});

test.describe("mobile practice", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("explains mistakes, resets on close and permits skipping a check", async ({ page }) => {
    await page.goto(story);
    const dialog = page.getByRole("dialog");
    await button(page, "Try an example").tap();
    await button(page, "40%").tap();
    await button(page, "Next question").tap();
    await button(page, "50%").tap();
    await button(page, "Next question").tap();
    await button(page, "Up 25 percentage points").tap();
    await expect(dialog).toContainText("relative change");
    await button(page, "Next question").tap();
    await button(page, "They must have risen.").tap();
    await expect(dialog).toContainText("Cheaper materials alone");
    await button(page, "Next question").tap();
    await button(page, "The company’s share price").tap();
    await expect(dialog).toContainText("paid for ownership");
    await button(page, "See results").tap();
    await expect(dialog).toContainText("2 of 5 correct");
    await button(page, "Check my understanding").tap();
    await button(page, "Skip this check").tap();
    await expect(dialog).toContainText("Guided example · 2 of 5 correct");
    await button(page, "Return to research").tap();
    await button(page, "Try an example").tap();
    await expect(dialog).toContainText("Question 1 of 5");
    await button(page, "Skip and return to research").tap();
    await expect(dialog).toBeHidden();
  });

  test("compares scores and schedules a fresh review only on request", async ({ page }) => {
    const now = new Date("2026-03-01T10:00:00Z");
    await page.clock.setFixedTime(now);
    await page.goto(story);
    const dialog = page.getByRole("dialog");
    const saved = () => page.evaluate(key => localStorage.getItem(key), storageKey);
    await button(page, "Try an example").tap();
    await button(page, "Take a starting check first").tap();
    await expect(dialog).toContainText("Company D");
    await complete(page, ["40%", "30%", "Down 10 percentage points", "They must have fallen.", "Total revenue in each year"]);
    await expect(dialog).toContainText("Starting check · 3 of 5 correct");
    await button(page, "Start the example").tap();
    await complete(page, guided);
    await button(page, "Check my understanding").tap();
    await expect(dialog).toContainText("Company E");
    await complete(page, ["35%", "45%", "Up 10 percentage points", uncertain, prices]);
    await expect(dialog).toContainText("Final check · 5 of 5 correct");
    await expect(dialog).toContainText("Starting check · 3 of 5 correct");
    expect(await saved()).toBeNull();
    await button(page, "Save a seven-day review").tap();
    const due = now.getTime() + 7 * 86400000;
    expect(JSON.parse((await saved()) ?? "null")).toEqual({ score: 5, total: 5, due });
    await page.clock.setFixedTime(new Date(due - 1000));
    await page.reload();
    await expect(button(page, "Try an example")).toBeVisible();
    await page.clock.setFixedTime(new Date(due));
    await page.reload();
    await button(page, "Gross margin review ready").tap();
    await button(page, "Start seven-day review").tap();
    await expect(dialog).toContainText("Company F");
    await complete(page, review);
    await expect(dialog).toContainText("Seven-day review · 5 of 5 correct");
    await expect(dialog).toContainText("After the lesson · 5 of 5 correct");
    await button(page, "Finish review").tap();
    expect(await saved()).toBeNull();
  });

  test("retains the original scale for saved four-question scores and allows removal", async ({ page }) => {
    await page.goto(story);
    await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ due: 1, score: 4 })), storageKey);
    await page.reload();
    await button(page, "Gross margin review ready").tap();
    await button(page, "Start seven-day review").tap();
    await button(page, "Skip this check").tap();
    await button(page, "Start seven-day review").tap();
    await complete(page, review);
    await expect(page.getByRole("dialog")).toContainText("After the lesson · 4 of 4 correct");
    await button(page, "Return to research").tap();
    await button(page, "Gross margin review ready").tap();
    await button(page, "Remove review").tap();
    expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBeNull();
    await button(page, "Take a starting check first").tap();
    await button(page, "Skip this check").tap();
    await expect(page.getByRole("dialog")).toContainText("Guided example · Company A");
  });
});
