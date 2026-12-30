import { act, renderHook } from "@testing-library/react";
import { err, ok } from "neverthrow";
import { useAddCardToWorkspace } from "../useAddCardToWorkspace";
import { useWorkspaceManager } from "../useWorkspaceManager";
import { trackFirstResearchAction } from "@/lib/analytics/acquisition";

const mockInit = jest.fn();
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ supabase: {}, user: { id: "test" } }),
}));
jest.mock("@/lib/analytics/acquisition", () => ({ trackFirstResearchAction: jest.fn() }));
jest.mock("@/components/game/cards/initializers", () => ({}));
jest.mock("@/components/game/cards/updateHandlerInitializer", () => ({}));
jest.mock("@/components/game/cardInitializer.types", () => ({
  getCardInitializer: () => mockInit,
}));
jest.mock("@/components/game/cardRehydration", () => ({
  rehydrateCardFromStorage: (card: object) => card,
}));

const key = "finSignal-mainWorkspace-v1";
const card = { symbol: "DEMO", type: "profile", id: "1" };
beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  mockInit.mockResolvedValue(ok(card));
});
afterEach(() => { jest.restoreAllMocks(); });

it("counts successful single or bulk saves, excluding duplicates and failed initializers", async () => {
  const { result } = renderHook(useAddCardToWorkspace);
  mockInit.mockResolvedValueOnce(err(new Error("unavailable")));
  await result.current.addCard("DEMO");
  expect(trackFirstResearchAction).not.toHaveBeenCalled();
  await result.current.addCard("DEMO");
  expect(trackFirstResearchAction).toHaveBeenCalledWith({ id: "test" }, "workspace_added");
  await result.current.addCards([{ symbol: "DEMO" }]);
  expect(trackFirstResearchAction).toHaveBeenCalledTimes(1);
  localStorage.clear();
  await result.current.addCards([{ symbol: "DEMO" }]);
  expect(trackFirstResearchAction).toHaveBeenCalledTimes(2);
});

it("counts a direct Workspace add, excluding rehydration and duplicates", async () => {
  localStorage.setItem(key, JSON.stringify([{ ...card, id: "2", symbol: "OTHER" }]));
  const { result } = renderHook(useWorkspaceManager);
  const add = (symbol: string) => act(async () => {
    await result.current.addCardToWorkspace({ symbol, cardTypes: ["profile"] });
  });
  await add("OTHER");
  expect(trackFirstResearchAction).not.toHaveBeenCalled();
  await add("DEMO");
  expect(JSON.parse(localStorage.getItem(key)!)).toHaveLength(2);
  expect(trackFirstResearchAction).toHaveBeenCalledTimes(1);
  expect(trackFirstResearchAction).toHaveBeenCalledWith({ id: "test" }, "workspace_added");
});

it("does not count failed storage writes from either save path", async () => {
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  const direct = renderHook(useWorkspaceManager);
  const external = renderHook(useAddCardToWorkspace);
  await act(async () => {
    await external.result.current.addCard("DEMO");
    await direct.result.current.addCardToWorkspace({ symbol: "DEMO", cardTypes: ["profile"] });
  });
  expect(trackFirstResearchAction).not.toHaveBeenCalled();
});
