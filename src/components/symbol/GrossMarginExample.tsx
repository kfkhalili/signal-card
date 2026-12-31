"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { GrossMarginCheck } from "./GrossMarginCheck";
import { useGrossMarginReview, ReviewOptions } from "./GrossMarginReview";
import { cases, type Company } from "./grossMarginQuestions";

function Practice({ schedule }: { schedule: ReturnType<typeof useGrossMarginReview> }) {
  const [company, setCompany] = useState<Company>("A");
  const [startingScore, setStartingScore] = useState<number>();
  const [score, setScore] = useState<number>();
  const [practiceResult, setPracticeResult] = useState<{ company: Company; score: number }>();
  const summary = useRef<HTMLDivElement>(null);
  const practice = company === "A" || company === "B" || company === "C";
  const { review, due, save, error } = schedule;

  useEffect(() => { summary.current?.focus(); }, [score]);

  function start(next: Company) {
    setCompany(next);
    setScore(undefined);
  }

  function skipCheck() {
    if (company === "E" && practiceResult) {
      setCompany(practiceResult.company);
      setScore(practiceResult.score);
    } else {
      start("A");
    }
  }

  const options = company === "A" && (
    <div className="text-center text-xs">
      {due && review && (
        <Button className="w-full" onClick={() => start("F")}>Start seven-day review</Button>
      )}
      {!due && startingScore === undefined && (
        <Button variant="link" size="sm" onClick={() => start("D")}>Take a starting check first</Button>
      )}
      {review && (
        <p>
          Review saved for {new Date(review.due).toLocaleDateString()} in this browser.
          <Button variant="link" size="sm" onClick={() => save()}>Remove review</Button>
        </p>
      )}
      {error && <p role="alert">This browser couldn’t update the saved review.</p>}
    </div>
  );

  return (
    <div className="min-w-0 space-y-2 text-sm">
      {score === undefined ? (
        <>
          <GrossMarginCheck key={company} company={company} onComplete={setScore} firstStepOptions={options} />
          {!practice && <Button variant="ghost" className="w-full" onClick={skipCheck}>Skip this check</Button>}
        </>
      ) : (
        <div ref={summary} tabIndex={-1} className="space-y-3 outline-none">
          <h3 className="text-lg font-semibold">{cases[company].title} · {score} of 5 correct</h3>
          {company === "D" && (
            <Button className="w-full" onClick={() => { setStartingScore(score); start("A"); }}>Start the example</Button>
          )}
          {practice && (
            <>
              <p>Gross margin tells you how much of each sales dollar remains after cost of sales. Check costs, product mix and unit prices to find out why it changed.</p>
              <details>
                <summary className="cursor-pointer font-medium">How can product mix change the margin?</summary>
                <p className="mt-2">Two products earn 20¢ and 60¢ per dollar. Equal sales dollars give a 40% margin. If the first product brings in three of every four dollars, gross profit is 3 × 20¢ + 60¢ = $1.20 on $4 of sales. The margin falls to 30% even with unchanged prices and costs per unit.</p>
              </details>
              <Button className="w-full" onClick={() => start(company === "B" ? "C" : "B")}>Try another company</Button>
              <Button variant="outline" className="w-full" onClick={() => {
                setPracticeResult({ company, score });
                start("E");
              }}>Check my understanding</Button>
            </>
          )}
          {company === "E" && (
            <>
              {startingScore !== undefined && <p>Starting check · {startingScore} of 5 correct</p>}
              <ReviewOptions schedule={schedule} score={score} />
            </>
          )}
          {company === "F" && (
            <>
              {review && <p>After the lesson · {review.score} of {review.total} correct</p>}
              <Button className="w-full" onClick={() => { save(); start("A"); }}>Finish review</Button>
            </>
          )}
        </div>
      )}
      <DialogClose asChild>
        <Button className="w-full" variant="ghost">
          {score === undefined ? "Skip and return to research" : "Return to research"}
        </Button>
      </DialogClose>
    </div>
  );
}

export function GrossMarginExample({ learnerId }: { learnerId?: string }) {
  const schedule = useGrossMarginReview(learnerId);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" className="h-auto px-0 py-1 text-xs">{schedule.due ? "Gross margin review ready" : "Try an example"}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg p-4 sm:p-5">
        <div className="space-y-1 pr-6">
          <DialogTitle>Understanding gross margin</DialogTitle>
          <DialogDescription>Five questions · Fictional companies and figures</DialogDescription>
        </div>
        <Practice schedule={schedule} />
      </DialogContent>
    </Dialog>
  );
}
