// Fixed fictional cases keep the lesson independent of the company being researched.
export const cases = {
  A: { title: "Guided example", sales: [100, 100], costs: [60, 50] },
  B: { title: "Practice", sales: [200, 300], costs: [120, 195] },
  C: { title: "Practice", sales: [400, 250], costs: [280, 150] },
  D: { title: "Starting check", sales: [300, 500], costs: [180, 350] },
  E: { title: "Final check", sales: [400, 200], costs: [260, 110] },
  F: { title: "Seven-day review", sales: [600, 360], costs: [450, 234] },
} as const;

export type Company = keyof typeof cases;

interface Choice {
  label: string;
  explanation: string;
}

interface Question {
  skill: string;
  prompt: string;
  correct: Choice;
  alternatives: Choice[];
}

const priceCheck: Question = {
  skill: "Investigate",
  prompt: "Which evidence would best show whether selling prices changed?",
  correct: {
    label: "Unit selling prices for the same products in both years",
    explanation: "Comparing like-for-like sales isolates price changes from changes in quantity or product mix.",
  },
  alternatives: [
    { label: "The company’s share price", explanation: "A share price tells you what investors paid for ownership." },
    { label: "Total revenue in each year", explanation: "Revenue can change when a company sells more units at the same price." },
    { label: "The number of units sold", explanation: "Volume alone tells you how many units sold, without their prices." },
  ],
};

const mixCheck: Question = {
  skill: "Investigate",
  prompt: "Which evidence would best test whether a shift in product mix changed the margin?",
  correct: {
    label: "Sales and gross margin by product in both years",
    explanation: "Compare each product’s share of sales and margin. A larger share for a higher-margin product can lift the overall margin.",
  },
  alternatives: [
    { label: "The company’s total sales", explanation: "The total hides which products generated those sales." },
    { label: "The number of products available", explanation: "A catalogue lists the products available. You still need to know how much each one sold." },
    { label: "The company’s total gross profit", explanation: "Total profit combines all products and hides their individual contributions." },
  ],
};

export function grossMarginQuestions(company: Company) {
  const { sales, costs } = cases[company];
  const profit = sales.map((amount, i) => amount - costs[i]);
  const margin = profit.map((amount, i) => amount * 100 / sales[i]);
  const delta = margin[1] - margin[0];
  const points = Math.abs(delta);
  const direction = delta > 0 ? "Up" : "Down";
  const relative = Number((100 * points / margin[0]).toFixed(1));
  const profitChange = profit[1] > profit[0] ? "rose" : "fell";
  const marginChange = delta > 0 ? "rose" : "fell";
  const markup = (i: number) => ({
    label: `${Number((profit[i] * 100 / costs[i]).toFixed(1))}%`,
    explanation: "That’s markup. Markup divides gross profit by cost of sales. Margin divides it by sales.",
  });
  const calculation = (i: number) =>
    `($${sales[i]} − $${costs[i]}) ÷ $${sales[i]} = ${margin[i]}%. That leaves ${margin[i]}¢ per dollar of sales before other expenses.`;

  const questions: Question[] = [
    {
      skill: "Calculate",
      prompt: "What was the gross margin in Year 1?",
      correct: { label: `${margin[0]}%`, explanation: calculation(0) },
      alternatives: [
        { label: `${100 - margin[0]}%`, explanation: "That’s the share spent on cost of sales. Gross margin measures the share left over." },
        { label: "100%", explanation: "A 100% margin would mean there was no cost of sales." },
        markup(0),
      ],
    },
    {
      skill: "Compare",
      prompt: "What was the gross margin in Year 2?",
      correct: { label: `${margin[1]}%`, explanation: calculation(1) },
      alternatives: [
        { label: `${margin[0]}%`, explanation: "That’s the first year’s margin. Use the sales and costs from Year 2 together." },
        { label: `${points}%`, explanation: "That number describes the gap in percentage points between the two margins." },
        markup(1),
      ],
    },
    {
      skill: "Interpret",
      prompt: "How did gross margin change from Year 1 to Year 2?",
      correct: {
        label: `${direction} ${points} percentage points`,
        explanation: `${margin[1]}% − ${margin[0]}% = ${delta > 0 ? "+" : "−"}${points} percentage points. Gross profit ${profitChange} from $${profit[0]} to $${profit[1]}, ${profitChange === marginChange ? "and" : "but"} margin ${marginChange}.`,
      },
      alternatives: [
        { label: `${direction} ${relative} percentage points`, explanation: `${relative}% is the relative change from the starting margin. For percentage points, subtract the two rates directly.` },
        { label: `${delta > 0 ? "Down" : "Up"} ${points} percentage points`, explanation: "The size is right, but the direction is reversed. Subtract Year 1 from Year 2." },
        { label: `${direction} ${margin[1]} percentage points`, explanation: "That’s the ending margin. The change depends on where it started." },
      ],
    },
    {
      skill: "Reason",
      prompt: `Gross margin ${marginChange}. What can we conclude about selling prices?`,
      correct: {
        label: "They could have stayed the same.",
        explanation: company === "A"
          ? "Sales stayed at $100 while cost of sales fell by $10. Cheaper materials alone could explain the entire gain."
          : "Changes in input costs or in the mix of products sold can move the margin even at unchanged selling prices.",
      },
      alternatives: [
        { label: "They must have risen.", explanation: "Higher prices are only one possible change. The figures give no unit prices." },
        { label: "They must have fallen.", explanation: "A change in sales or costs does not establish a price cut." },
        { label: "They definitely stayed the same.", explanation: "Unchanged prices are possible, but a price change could also be offset by a change in volume." },
      ],
    },
    company === "B" || company === "C" || company === "F" ? mixCheck : priceCheck,
  ];

  // Vary the answer position across questions and companies, keeping it stable on rerender.
  const offset = Object.keys(cases).indexOf(company);
  return questions.map(({ skill, prompt, correct, alternatives }, index) => {
    const choices = [...alternatives];
    const correctIndex = ([1, 0, 2, 1, 3][index] + offset) % 4;
    choices.splice(correctIndex, 0, correct);
    return { skill, prompt, choices, correctIndex };
  });
}
