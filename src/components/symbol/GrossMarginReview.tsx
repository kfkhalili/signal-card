"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";

const week = 7 * 24 * 60 * 60 * 1000;
const reviewSchema = z.object({
  due: z.number().int().positive().max(8.64e15),
  score: z.number().int().min(0).max(5),
  // Earlier saved reviews used four questions and stored no denominator.
  total: z.union([z.literal(4), z.literal(5)]).default(4),
}).refine(({ score, total }) => score <= total);
type Review = z.infer<typeof reviewSchema>;

export function useGrossMarginReview(learnerId?: string) {
  const key = learnerId ? "tickered:gross-margin:v1:" + learnerId : undefined;
  const [review, setReview] = useState<Review>();
  const [due, setDue] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!key) return;
    function load() {
      if (!key) return;
      try {
        const saved = reviewSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
        setReview(saved.data);
        setDue(!!saved.data && Date.now() >= saved.data.due);
      } catch {
        // Practice remains available when the browser blocks storage.
        setReview(undefined);
        setDue(false);
      }
    }
    load();
    window.addEventListener("focus", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", load);
    };
  }, [key]);

  function save(score?: number) {
    if (!key) return;
    try {
      const next: Review | undefined = score === undefined ? undefined : { due: Date.now() + week, score, total: 5 };
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setReview(next);
      setDue(false);
      setError(false);
    } catch {
      setError(true);
    }
  }

  return { review, due, save, error, canSave: !!key };
}

export function ReviewOptions({ score, schedule }: {
  score: number;
  schedule: ReturnType<typeof useGrossMarginReview>;
}) {
  const { review, save, error, canSave } = schedule;
  return (
    <div className="space-y-3 text-sm">
      <p>Back in your research, look for a change in costs or product mix before drawing a conclusion about prices.</p>
      {canSave && !review && (
        <>
          <p>Want a fresh case in seven days? Save only your score and review date in this browser. Come back to Gross Margin on any company page.</p>
          <Button className="w-full whitespace-normal" onClick={() => save(score)}>Save a seven-day review</Button>
        </>
      )}
      {review && <p role="status">Review saved for {new Date(review.due).toLocaleDateString()} in this browser.</p>}
      {error && <p role="alert">This browser couldn’t save the change. You can still practice.</p>}
    </div>
  );
}
