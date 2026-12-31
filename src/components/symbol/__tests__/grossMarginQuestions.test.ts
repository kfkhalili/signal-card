import { cases, grossMarginQuestions, type Company } from "../grossMarginQuestions";

const prices = "Unit selling prices for the same products in both years";
const mix = "Sales and gross margin by product in both years";
const answers: Record<Company, [string, string, string, string]> = {
  A: ["40%", "50%", "Up 10 percentage points", prices],
  B: ["40%", "35%", "Down 5 percentage points", mix],
  C: ["30%", "40%", "Up 10 percentage points", mix],
  D: ["40%", "30%", "Down 10 percentage points", prices],
  E: ["35%", "45%", "Up 10 percentage points", prices],
  F: ["25%", "35%", "Up 10 percentage points", mix],
};

it.each(Object.keys(cases) as Company[])("has five unambiguous, explained answers for Company %s", company => {
  const questions = grossMarginQuestions(company);
  expect(questions.map(q => q.skill)).toEqual(["Calculate", "Compare", "Interpret", "Reason", "Investigate"]);
  const [first, second, difference, evidence] = answers[company];
  expect(questions.map(q => q.choices[q.correctIndex].label)).toEqual([
    first, second, difference, "They could have stayed the same.", evidence,
  ]);
  for (const { choices } of questions) {
    expect(choices).toHaveLength(4);
    expect(new Set(choices.map(c => c.label)).size).toBe(4);
    expect(new Set(choices.map(c => c.explanation)).size).toBe(4);
    for (const option of choices) expect(option.explanation.trim()).not.toBe("");
  }
});

it("distinguishes a relative percentage from a change in points and dollars from margin", () => {
  const change = grossMarginQuestions("A")[2];
  expect(change.choices.find(c => c.label === "Up 25 percentage points")?.explanation).toContain("relative change");
  const divergence = grossMarginQuestions("B")[2];
  expect(divergence.choices[divergence.correctIndex].explanation).toContain("rose from $80 to $105, but margin fell");
});
