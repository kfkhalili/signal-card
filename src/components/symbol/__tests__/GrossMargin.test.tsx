import { act, render, screen } from "@testing-library/react";
import { Option } from "effect";
import { useSymbolAnalysisData } from "@/hooks/useSymbolAnalysisData";
import { GrossMargin } from "../GrossMargin";

const mockFetchRatios = jest.fn();
const mockSubscribe = jest.fn();
const mockClient = {
  channel: () => ({ on: () => ({ subscribe: jest.fn() }) }),
  removeChannel: jest.fn(),
  from: (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      gte: () => query,
      limit: () => query,
      maybeSingle: () => table === "ratios_ttm" ? mockFetchRatios() :
        Promise.resolve({ data: table === "listed_symbols" ? { symbol: "TEST" } : null }),
      then: (resolve: (response: { data: null }) => void) => Promise.resolve({ data: null }).then(resolve),
    };
    return query;
  },
};

jest.mock("lucide-react", () => ({ X: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ supabase: mockClient }) }));
jest.mock("@/contexts/RealtimeStockContext", () => ({ useRealtimeStock: () => ({ manager: null }) }));
jest.mock("@/lib/supabase/realtime-service", () => ({
  subscribeToAllSymbolUpdates: (...args: unknown[]) => mockSubscribe(...args),
}));

function TestMetric({ ticker = "TEST" }: { ticker?: string }) {
  const { grossMargin, ratiosLoading } = useSymbolAnalysisData(ticker);
  return <GrossMargin margin={Option.getOrNull(grossMargin)} loading={ratiosLoading} />;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSubscribe.mockReturnValue(jest.fn());
});

it.each([[0, "0.0%"], [-0.105, "-10.5%"], [0.4, "40.0%"], [null, "Unavailable"], [NaN, "Unavailable"]])(
  "renders a trailing margin of %s as %s", async (margin, expected) => {
    mockFetchRatios.mockResolvedValue({ data: { symbol: "TEST", gross_profit_margin_ttm: margin } });
    render(<TestMetric />);
    expect(screen.getByText(/Loading gross margin/)).toBeInTheDocument();
    expect(await screen.findByText(String(expected))).toBeInTheDocument();
    expect(screen.queryByText(/Loading gross margin/)).toBeNull();
    expect(screen.getByText(/Gross profit per \$1 of revenue/)).toHaveTextContent(/trailing 12 months/i);
    expect(screen.getByText(/40¢/)).toHaveTextContent(/product mix/);
    expect(mockFetchRatios).toHaveBeenCalledTimes(1);
  }
);

it("settles an empty response and accepts a later live zero", async () => {
  mockFetchRatios.mockResolvedValue({ data: null });
  render(<TestMetric />);
  expect(await screen.findByText("Unavailable")).toBeInTheDocument();
  act(() => mockSubscribe.mock.calls[0][1].onRatiosTTMUpdate({
    new: { symbol: "TEST", gross_profit_margin_ttm: 0 },
  }));
  expect(screen.getByText("0.0%")).toBeInTheDocument();
});

it("settles a failed request without inventing a value", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    mockFetchRatios.mockRejectedValue(new Error("offline"));
    render(<TestMetric />);
    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("initial ratios"), expect.any(Error));
  } finally {
    log.mockRestore();
  }
});

it("does not display the previous company's margin while changing tickers", async () => {
  mockFetchRatios.mockResolvedValueOnce({ data: { symbol: "TEST", gross_profit_margin_ttm: 0.4 } })
    .mockResolvedValueOnce({ data: null });
  const { rerender } = render(<TestMetric />);
  await screen.findByText("40.0%");
  rerender(<TestMetric ticker="OTHER" />);
  expect(screen.queryByText("40.0%")).toBeNull();
  expect(await screen.findByText("Unavailable")).toBeInTheDocument();
});

it("ignores an earlier company's slow response after navigation", async () => {
  const request = Promise.withResolvers<{ data: { symbol: string; gross_profit_margin_ttm: number } }>();
  mockFetchRatios.mockReturnValueOnce(request.promise)
    .mockResolvedValueOnce({ data: { symbol: "OTHER", gross_profit_margin_ttm: -0.2 } });
  const { rerender } = render(<TestMetric />);
  await act(async () => undefined);
  expect(mockFetchRatios).toHaveBeenCalledTimes(1);
  rerender(<TestMetric ticker="OTHER" />);
  await screen.findByText("-20.0%");
  await act(async () => { request.resolve({ data: { symbol: "TEST", gross_profit_margin_ttm: 0.4 } }); });
  expect(screen.getByText("-20.0%")).toBeInTheDocument();
});
