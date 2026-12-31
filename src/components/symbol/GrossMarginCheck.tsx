"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cases, grossMarginQuestions, type Company } from "./grossMarginQuestions";

interface CheckProps {
  company: Company;
  onComplete: (score: number) => void;
  firstStepOptions?: ReactNode;
}

export function GrossMarginCheck({ company, onComplete, firstStepOptions }: CheckProps) {
  const { title, sales, costs } = cases[company];
  const questions = grossMarginQuestions(company);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number>();
  const [score, setScore] = useState(0);
  const question = questions[index];
  const correct = question.choices[question.correctIndex];
  const answered = selected !== undefined;
  const isCorrect = selected === question.correctIndex;
  const last = index === questions.length - 1;
  const step = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (answered) feedback.current?.focus();
    else step.current?.focus();
  }, [answered, index]);

  function advance() {
    const nextScore = score + Number(isCorrect);
    if (last) {
      onComplete(nextScore);
      return;
    }
    setScore(nextScore);
    setSelected(undefined);
    setIndex(index + 1);
  }

  return (
    <div className="min-w-0 space-y-3 text-sm">
      <div ref={step} tabIndex={-1} className="space-y-2 outline-none">
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium">
          <span>{title} · Company {company}</span>
          <span className="tabular-nums">Question {index + 1} of {questions.length}</span>
        </div>
        <div aria-hidden="true" className="flex gap-1">
          {questions.map(({ skill }, i) => (
            <span key={skill} className={cn("h-1 flex-1 rounded-full", i <= index ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <table aria-label={`Company ${company} annual figures`} className="w-full text-right tabular-nums">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 text-left">Period</th>
              <th scope="col">Sales</th><th scope="col">Cost of sales</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((amount, year) => (
              <tr key={year} className={cn(index === year && "font-semibold text-primary")}>
                <th scope="row" className="py-1 text-left font-medium">Year {year + 1}</th>
                <td>${amount}</td><td>${costs[year]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{question.skill}</p>
          <h3 className="mt-1 text-base font-semibold leading-snug">{question.prompt}</h3>
        </div>
      </div>
      {selected === undefined ? (
        <>
          {company === "A" && index === 0 && (
            <p>Subtract cost of sales from sales, then divide by sales. Express the result as a percentage.</p>
          )}
          <div role="group" aria-label={question.prompt} className={cn("grid gap-2", index < 2 && "grid-cols-2")}>
            {question.choices.map(({ label }, i) => (
              <Button
                key={label}
                variant="outline"
                className="h-auto min-h-11 justify-start whitespace-normal px-3 text-left"
                onClick={() => setSelected(i)}
              >
                <span aria-hidden="true" className="text-xs font-semibold opacity-75">{"ABCD"[i]}</span>
                {label}
              </Button>
            ))}
          </div>
          {index === 0 && firstStepOptions}
        </>
      ) : (
        <>
          <div ref={feedback} tabIndex={-1} className={cn(
            "space-y-2 rounded-lg border p-3 outline-none",
            isCorrect ? "border-emerald-500/50 bg-emerald-500/5" : "border-amber-500/50 bg-amber-500/5"
          )}>
            <p className="font-semibold">{isCorrect ? "Correct" : "Not quite"} · {question.choices[selected].label}</p>
            {!isCorrect && (
              <>
                <p>{question.choices[selected].explanation}</p>
                <p className="font-semibold">Correct answer · {correct.label}</p>
              </>
            )}
            <p>{correct.explanation}</p>
          </div>
          <Button className="w-full" onClick={advance}>{last ? "See results" : "Next question"}</Button>
        </>
      )}
    </div>
  );
}
