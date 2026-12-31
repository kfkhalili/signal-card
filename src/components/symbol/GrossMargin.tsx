import { GrossMarginExample } from "./GrossMarginExample";
import { MetricRow } from "./MetricRow";

interface GrossMarginProps {
  margin: number | null;
  loading: boolean;
  learnerId?: string;
}

export function GrossMargin({ margin, loading, learnerId }: GrossMarginProps) {
  return (
    <div>
      <MetricRow
        label="Gross Margin"
        subtext="Gross profit per $1 of revenue · trailing 12 months"
        value={
          <span role="status" className="whitespace-nowrap">
            {loading ? (
              <span className="block h-4 w-16 animate-pulse rounded bg-muted">
                <span className="sr-only">Loading gross margin</span>
              </span>
            ) : margin === null ? (
              <span className="text-sm text-muted-foreground">Unavailable</span>
            ) : (
              (margin * 100).toFixed(1) + "%"
            )}
          </span>
        }
      />
      <details className="text-xs leading-relaxed text-muted-foreground">
        <summary className="w-fit cursor-pointer py-1 font-medium text-foreground">
          How to read gross margin
        </summary>
        <p>
          For example, a 40% margin leaves 40¢ of each $1 of sales after the
          cost of sales, before other expenses. Lower costs or a different
          product mix can lift the margin even if prices stay the same.
        </p>
      </details>
      <GrossMarginExample key={learnerId} learnerId={learnerId} />
    </div>
  );
}
