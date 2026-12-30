// src/hooks/useWorkspaceManager.ts
"use client";

import { useState, useEffect, useCallback, useMemo, useRef, useEffectEvent } from "react";
import { trackFirstResearchAction } from "@/lib/analytics/acquisition";
import { arrayMove } from "@dnd-kit/sortable";
import { type DragEndEvent } from "@dnd-kit/core";
import useLocalStorage from "@/hooks/use-local-storage";
import { useAuth } from "@/contexts/AuthContext";
import { Result } from "neverthrow";
import type {
  DisplayableCard,
  ConcreteCardData,
  DisplayableCardState,
} from "@/components/game/types";
import type { AddCardFormValues } from "@/components/workspace/AddCardForm";
import type {
  OnGenericInteraction,
  InteractionPayload,
  RequestNewCardInteraction,
  NavigateExternalInteraction,
  CardType,
} from "@/components/game/cards/base-card/base-card.types";
import { rehydrateCardFromStorage } from "@/components/game/cardRehydration";
import type { ProfileDBRow } from "@/hooks/useStockData";
import type {
  LiveQuoteIndicatorDBRow,
  FinancialStatementDBRow,
  RatiosTtmDBRow,
  DividendHistoryDBRow,
  RevenueProductSegmentationDBRow,
  GradesHistoricalDBRow,
  ExchangeVariantsDBRow,
} from "@/lib/supabase/realtime-service";
import type { Database } from "@/lib/supabase/database.types";
import {
  getCardInitializer,
  type CardInitializationContext,
} from "@/components/game/cardInitializer.types";
import "@/components/game/cards/initializers";
import {
  getCardUpdateHandler,
  type CardUpdateEventType,
} from "@/components/game/cardUpdateHandler.types";
import "@/components/game/cards/updateHandlerInitializer";
import { createCustomCard } from "@/lib/custom-cards/createCustomCard";
import { findSourceCardForItem } from "@/lib/custom-cards/utils";

type ExchangeMarketStatusRecord =
  Database["public"]["Tables"]["exchange_market_status"]["Row"];

const INITIAL_ACTIVE_CARDS: DisplayableCard[] = [];
const WORKSPACE_LOCAL_STORAGE_KEY = "finSignal-mainWorkspace-v1";

interface BaseStoredCard {
  id: string;
  type: CardType;
  symbol: string;
  createdAt: number;
  isFlipped: boolean;
  companyName?: string | null;
  displayCompanyName?: string | null;
  logoUrl?: string | null;
  [key: string]: unknown;
}
type StoredCardRawArray = BaseStoredCard[];

const INITIAL_RAW_CARDS: StoredCardRawArray = [];

export interface SelectedDataItem {
  id: string;
  sourceCardId: string;
  sourceCardSymbol: string;
  label: string;
  value: string | number | React.ReactNode;
  unit?: string;
  isMonetary?: boolean;
  currency?: string | null;
  isValueAsPercentage?: boolean;
}

type SortKey = "symbol" | "type" | "createdAt" | "manual";
type SortOrder = "asc" | "desc";
export interface SortConfig {
  key: SortKey;
  order: SortOrder;
}

const getConcreteCardData = (card: DisplayableCard): ConcreteCardData => {
  const cardClone = { ...card };
  delete (cardClone as Partial<DisplayableCardState>).isFlipped;
  return cardClone as ConcreteCardData;
};

export function useWorkspaceManager() {
  const { supabase, user } = useAuth();

  const [rawCardsFromStorage, setCardsInLocalStorage] =
    useLocalStorage<StoredCardRawArray>(
      WORKSPACE_LOCAL_STORAGE_KEY,
      INITIAL_RAW_CARDS
    );

  const [activeCards, setActiveCards] = useState<DisplayableCard[]>(() => {
    if (Array.isArray(rawCardsFromStorage)) {
      return (
        rawCardsFromStorage
          .map((cardObject) =>
            rehydrateCardFromStorage(cardObject as Record<string, unknown>)
          )
          .filter((card): card is DisplayableCard => card !== null) ||
        INITIAL_ACTIVE_CARDS
      );
    }
    return INITIAL_ACTIVE_CARDS;
  });

  const [isAddingCardInProgress, setIsAddingCardInProgress] =
    useState<boolean>(false);
  const [exchangeStatuses, setExchangeStatuses] = useState<
    Record<string, ExchangeMarketStatusRecord>
  >({});

  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedDataItems, setSelectedDataItems] = useState<
    SelectedDataItem[]
  >([]);
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    key: "createdAt",
    order: "desc",
  });

  const displayedCards = useMemo(() => {
    const cardsToSort = [...activeCards];
    cardsToSort.sort((a, b) => {
      const { key, order } = sortConfig;

      if (key === "manual") {
        return 0; // Keep the existing user-defined order
      }

      if (key === "createdAt") {
        return order === "asc"
          ? a.createdAt - b.createdAt
          : b.createdAt - a.createdAt;
      }

      const valA = (key === "symbol" ? a.symbol : a.type).toLowerCase();
      const valB = (key === "symbol" ? b.symbol : b.type).toLowerCase();

      if (valA < valB) return order === "asc" ? -1 : 1;
      if (valA > valB) return order === "asc" ? 1 : -1;

      return b.createdAt - a.createdAt;
    });
    return cardsToSort;
  }, [activeCards, sortConfig]);

  const previousCount = useRef(activeCards.length);
  const recordWorkspaceAdd = useEffectEvent(() => {
    void trackFirstResearchAction(user, "workspace_added");
  });
  useEffect(() => {
    const added = activeCards.length > previousCount.current;
    previousCount.current = activeCards.length;
    const saved = setCardsInLocalStorage(activeCards as unknown as StoredCardRawArray);
    if (added && saved) recordWorkspaceAdd();
  }, [activeCards, setCardsInLocalStorage]);


  const uniqueSymbolsInWorkspace = useMemo(() => {
    const symbols = new Set<string>();
    activeCards.forEach((card) => {
      if (card.type !== "custom") {
        symbols.add(card.symbol);
      }
    });
    return Array.from(symbols);
  }, [activeCards]);

  const handleToggleItemSelection = useCallback(
    (item: SelectedDataItem) => {
      setSelectedDataItems((prev) => {
        const isSelected = prev.some((p) => p.id === item.id);
        if (isSelected) {
          return prev.filter((p) => p.id !== item.id);
        } else {
          if (prev.length >= 20) {
            return prev;
          }
          return [...prev, item];
        }
      });
      },
    []
  );

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        const oldIndex = displayedCards.findIndex((c) => c.id === active.id);
        const newIndex = displayedCards.findIndex((c) => c.id === over.id);

        if (oldIndex !== -1 && newIndex !== -1) {
          setActiveCards(arrayMove(displayedCards, oldIndex, newIndex));
          setSortConfig({ key: "manual", order: "asc" });
        }
      }
    },
    [displayedCards]
  );

  /**
   * Creates a custom card from selected data items.
   *
   * This function uses the isolated custom card creation logic from
   * src/lib/custom-cards/createCustomCard.ts, making it reusable
   * and easier to maintain.
   *
   * @param narrative - User-defined title for the card
   * @param description - Optional description for the back of the card
   * @returns The created custom card, or null if creation failed
   */
  const createCustomStaticCard = useCallback(
    (narrative: string, description?: string) => {
      if (selectedDataItems.length === 0) {
        return null;
      }

      const firstItem = selectedDataItems[0];
      const sourceCard = findSourceCardForItem(firstItem, activeCards);

      const newCustomCard = createCustomCard(
        {
          narrative,
          description,
          selectedItems: selectedDataItems,
          sourceCard: sourceCard ?? undefined,
        },
        {
          // Use default options - can be customized if needed
        }
      );

      if (!newCustomCard) {
        return null;
      }

      setActiveCards((prev) => [newCustomCard, ...prev]);
      setSelectedDataItems([]);
      setIsSelectionMode(false);

      return newCustomCard;
    },
    [activeCards, selectedDataItems]
  );

  const addCardToWorkspace = useCallback(
    async (
      values: AddCardFormValues,
      options?: { requestingCardId?: string }
    ) => {
      setIsAddingCardInProgress(true);

      if (!supabase) {
        setIsAddingCardInProgress(false);
        return;
      }

      const determinedSymbol = values.symbol;
      const cardTypesToAttempt = values.cardTypes;
      const requestingCardId = options?.requestingCardId;

      let cardsAddedCount = 0;
      let cardsReorderedCount = 0;
      const duplicateMessages: string[] = [];
      const errorMessages: string[] = [];

      for (const individualCardType of cardTypesToAttempt) {
        const existingCardIndex = activeCards.findIndex(
          (card) =>
            card.symbol === determinedSymbol && card.type === individualCardType
        );

        if (existingCardIndex !== -1) {
          const existingCard = activeCards[existingCardIndex];
          if (requestingCardId && existingCard.id !== requestingCardId) {
            setActiveCards((prevCards) => {
              const currentCards = [...prevCards];
              const sourceCardActualIndex = currentCards.findIndex(
                (c) => c.id === requestingCardId
              );
              const targetCardActualIndex = currentCards.findIndex(
                (c) => c.id === existingCard.id
              );
              if (
                sourceCardActualIndex !== -1 &&
                targetCardActualIndex !== -1 &&
                targetCardActualIndex !== sourceCardActualIndex + 1
              ) {
                const [cardToMove] = currentCards.splice(
                  targetCardActualIndex,
                  1
                );
                const insertAtIndex =
                  targetCardActualIndex < sourceCardActualIndex
                    ? sourceCardActualIndex
                    : sourceCardActualIndex + 1;
                currentCards.splice(insertAtIndex, 0, cardToMove);
                cardsReorderedCount++;
                return currentCards;
              }
              return prevCards;
            });
          } else {
            duplicateMessages.push(
              `${determinedSymbol} ${individualCardType} card already exists.`
            );
          }
          continue;
        }

        const initializer = getCardInitializer(individualCardType);
        if (!initializer) {
          errorMessages.push(
            `Unsupported card type: ${individualCardType} for ${determinedSymbol}.`
          );
          continue;
        }

        const initContext: CardInitializationContext = {
          symbol: determinedSymbol,
          supabase,
          activeCards,
        };

        const result: Result<DisplayableCard, Error> = await initializer(
          initContext
        );

        result.match(
          (newCardToAdd) => {
            setActiveCards((prev) => {
              const updatedCards = [...prev];
              if (requestingCardId) {
                const sourceIndex = updatedCards.findIndex(
                  (c) => c.id === requestingCardId
                );
                if (sourceIndex !== -1) {
                  updatedCards.splice(sourceIndex + 1, 0, newCardToAdd);
                } else {
                  updatedCards.unshift(newCardToAdd);
                }
              } else {
                updatedCards.unshift(newCardToAdd);
              }
              return updatedCards;
            });
            cardsAddedCount++;
          },
          (error) => {
            const errorMessage = `Could not add ${individualCardType} card for ${determinedSymbol}: ${error.message}`;
            errorMessages.push(errorMessage);
          }
        );
      }

      if (
        cardsAddedCount === 0 &&
        cardsReorderedCount === 0 &&
        duplicateMessages.length === 0 &&
        errorMessages.length === 0
      ) {
        // No action taken
      }

      setIsAddingCardInProgress(false);
    },
    [activeCards, supabase]
  );

  const onGenericInteraction: OnGenericInteraction = useCallback(
    async (payload: InteractionPayload) => {
      switch (payload.intent) {
        case "REQUEST_NEW_CARD": {
          const requestPayload = payload as RequestNewCardInteraction;
          const values: AddCardFormValues = {
            symbol: requestPayload.sourceCardSymbol,
            cardTypes: [requestPayload.targetCardType],
          };
          await addCardToWorkspace(values, {
            requestingCardId: requestPayload.sourceCardId,
          });
          break;
        }
        case "NAVIGATE_EXTERNAL": {
          const navigatePayload = payload as NavigateExternalInteraction;
          if (navigatePayload.url) {
            window.open(navigatePayload.url, "_blank", "noopener,noreferrer");
          }
          break;
        }
        case "FILTER_WORKSPACE_DATA": {
          // Filter action - implementation TBD
          break;
        }
        case "TRIGGER_CARD_ACTION": {
          // Card action triggered
          break;
        }
        default: {
          const unhandledPayload = payload as { intent: string };
          if (process.env.NODE_ENV === "development") {
            console.warn(
              "Unhandled interaction payload intent:",
              unhandledPayload.intent,
              payload
            );
          }
        }
      }
    },
    [addCardToWorkspace]
  );

  const handleLiveQuoteUpdate = useCallback(
    (leanQuoteData: LiveQuoteIndicatorDBRow) => {
      const eventType: CardUpdateEventType = "LIVE_QUOTE_UPDATE";

      // Only process cards that actually need quote updates (profile and price)
      // This prevents unnecessary warnings for cards that don't handle quote updates
      const cardTypesThatNeedQuoteUpdates: CardType[] = ["profile", "price"];

      // Use setTimeout to defer state update and avoid "setState during render" error
      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (
              card.symbol === leanQuoteData.symbol &&
              cardTypesThatNeedQuoteUpdates.includes(card.type)
            ) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  leanQuoteData
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const handleStaticProfileUpdate = useCallback(
    (updatedProfileDBRow: ProfileDBRow) => {
      const eventType: CardUpdateEventType = "STATIC_PROFILE_UPDATE";

      // Use setTimeout to defer state update and avoid "setState during render" error
      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedProfileDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedProfileDBRow
                );

                // Always apply updates when handler exists to ensure profile data propagates
                // The handler is responsible for returning updated data
                overallChanged = true;
                return { ...card, ...updatedConcreteData };
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const handleFinancialStatementUpdate = useCallback(
    (updatedStatementDBRow: FinancialStatementDBRow) => {
      const eventType: CardUpdateEventType = "FINANCIAL_STATEMENT_UPDATE";

      // Use setTimeout to defer state update and avoid "setState during render" error
      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          // First, check if any card needs full re-initialization
          const cardsNeedingReinit = prevActiveCards.filter((card) => {
            if (card.symbol === updatedStatementDBRow.symbol) {
              const concreteCardDataForHandler = getConcreteCardData(card);
              // For cash-use, solvency, and revenue cards, check if they're in empty state
              if (card.type === "cashuse") {
                const cardStaticData = (concreteCardDataForHandler as { staticData?: { latestStatementDate?: string | null } }).staticData;
                return cardStaticData?.latestStatementDate === null;
              } else if (card.type === "solvency") {
                const cardStaticData = (concreteCardDataForHandler as { staticData?: { statementDate?: string; statementPeriod?: string } }).staticData;
                return cardStaticData?.statementDate === "N/A" || cardStaticData?.statementPeriod === "N/A";
              } else if (card.type === "revenue") {
                const cardStaticData = (concreteCardDataForHandler as { staticData?: { statementDate?: string; statementPeriod?: string } }).staticData;
                return cardStaticData?.statementDate === "N/A" || cardStaticData?.statementPeriod === "N/A";
              }
            }
            return false;
          });

          // If cards need re-initialization, do it asynchronously
          if (cardsNeedingReinit.length > 0 && supabase) {
            cardsNeedingReinit.forEach(async (card) => {
              const initializer = getCardInitializer(card.type);
              if (initializer) {
                const initResult = await initializer({
                  symbol: card.symbol,
                  supabase,
                  activeCards: prevActiveCards,
                });
                initResult.match(
                  (newCard) => {
                    setActiveCards((currentCards) => {
                      return currentCards.map((c) =>
                        c.id === card.id ? newCard : c
                      );
                    });
                  },
                  (error) => {
                    console.error(`Failed to re-initialize ${card.type} card:`, error);
                  }
                );
              }
            });
            // Return early - the async re-init will update the cards
            return prevActiveCards;
          }

          // Otherwise, do normal update
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedStatementDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedStatementDBRow
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    [supabase]
  );

  const handleExchangeStatusUpdate = useCallback(
    (status: ExchangeMarketStatusRecord) => {
      setExchangeStatuses((prev) => ({
        ...prev,
        [status.exchange_code]: status,
      }));
    },
    []
  );

  const handleRatiosTTMUpdate = useCallback(
    (updatedRatiosDBRow: RatiosTtmDBRow) => {
      const eventType: CardUpdateEventType = "RATIOS_TTM_UPDATE";

      // Use setTimeout to defer state update and avoid "setState during render" error
      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedRatiosDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedRatiosDBRow
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const clearWorkspace = useCallback(() => {
    setActiveCards(INITIAL_ACTIVE_CARDS);
  }, []);

  /**
   * Removes all cards for a specific symbol from the workspace.
   *
   * @param symbol - The symbol whose cards should be removed
   */
  const removeCardsBySymbol = useCallback(
    (symbol: string) => {
      setActiveCards((prev) =>
        prev.filter((card) => card.symbol !== symbol)
      );
    },
    []
  );

  const handleDividendHistoryUpdate = useCallback(
    (updatedDividendDBRow: DividendHistoryDBRow) => {
      const eventType: CardUpdateEventType = "DIVIDEND_ROW_UPDATE";

      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedDividendDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedDividendDBRow
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const handleRevenueSegmentationUpdate = useCallback(
    (updatedSegmentationDBRow: RevenueProductSegmentationDBRow) => {
      const eventType: CardUpdateEventType = "REVENUE_SEGMENTATION_UPDATE";

      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedSegmentationDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedSegmentationDBRow
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const handleGradesHistoricalUpdate = useCallback(
    (updatedGradesDBRow: GradesHistoricalDBRow) => {
      const eventType: CardUpdateEventType = "GRADES_HISTORICAL_UPDATE";

      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            if (card.symbol === updatedGradesDBRow.symbol) {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedGradesDBRow
                );
                if (
                  JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler)
                ) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    []
  );

  const handleExchangeVariantsUpdate = useCallback(
    (updatedVariantDBRow: ExchangeVariantsDBRow) => {
      const eventType: CardUpdateEventType = "EXCHANGE_VARIANTS_UPDATE";

      setTimeout(() => {
        setActiveCards((prevActiveCards) => {
          // First, check if any card needs full re-initialization (empty state)
          const cardsNeedingReinit = prevActiveCards.filter((card) => {
            if (card.symbol === updatedVariantDBRow.symbol && card.type === "exchangevariants") {
              const concreteCardDataForHandler = getConcreteCardData(card);
              const cardLiveData = (concreteCardDataForHandler as { liveData?: { variants?: unknown[] } }).liveData;
              return cardLiveData?.variants?.length === 0;
            }
            return false;
          });

          // If cards need re-initialization, do it asynchronously
          if (cardsNeedingReinit.length > 0 && supabase) {
            cardsNeedingReinit.forEach(async (card) => {
              const initializer = getCardInitializer(card.type);
              if (initializer) {
                const initResult = await initializer({
                  symbol: card.symbol,
                  supabase,
                  activeCards: prevActiveCards,
                });
                initResult.match(
                  (newCard) => {
                    setActiveCards((currentCards) => {
                      return currentCards.map((c) =>
                        c.id === card.id ? newCard : c
                      );
                    });
                  },
                  (error) => {
                    console.error(`[useWorkspaceManager] Re-initialization failed for card ${card.id}:`, error);
                  }
                );
              }
            });
            // Return early - the async re-init will update the cards
            return prevActiveCards;
          }

          // Otherwise, do normal update
          let overallChanged = false;
          const updatedCards = prevActiveCards.map((card) => {
            // Exchange variants use symbol (renamed from base_symbol for consistency)
            if (card.symbol === updatedVariantDBRow.symbol && card.type === "exchangevariants") {
              const handler = getCardUpdateHandler(card.type, eventType);
              if (handler) {
                const concreteCardDataForHandler = getConcreteCardData(card);
                const updatedConcreteData = handler(
                  concreteCardDataForHandler,
                  updatedVariantDBRow
                );
                const hasChanged = JSON.stringify(updatedConcreteData) !==
                  JSON.stringify(concreteCardDataForHandler);
                if (hasChanged) {
                  overallChanged = true;
                  return { ...card, ...updatedConcreteData };
                }
              }
            }
            return card;
          });
          return overallChanged ? updatedCards : prevActiveCards;
        });
      }, 0);
    },
    [supabase]
  );

  const stockDataCallbacks = useMemo(
    () => ({
      onProfileUpdate: handleStaticProfileUpdate,
      onLiveQuoteUpdate: handleLiveQuoteUpdate,
      onExchangeStatusUpdate: handleExchangeStatusUpdate,
      onFinancialStatementUpdate: handleFinancialStatementUpdate,
      onRatiosTTMUpdate: handleRatiosTTMUpdate,
      onDividendHistoryUpdate: handleDividendHistoryUpdate,
      onRevenueSegmentationUpdate: handleRevenueSegmentationUpdate,
      onGradesHistoricalUpdate: handleGradesHistoricalUpdate,
      onExchangeVariantsUpdate: handleExchangeVariantsUpdate,
    }),
    [
      handleStaticProfileUpdate,
      handleLiveQuoteUpdate,
      handleExchangeStatusUpdate,
      handleFinancialStatementUpdate,
      handleRatiosTTMUpdate,
      handleDividendHistoryUpdate,
      handleRevenueSegmentationUpdate,
      handleGradesHistoricalUpdate,
      handleExchangeVariantsUpdate,
    ]
  );

  // MIGRATED: Subscription tracking is now automatic via realtime.subscription
  // When clients subscribe to postgres_changes events, Supabase automatically
  // tracks them in realtime.subscription. The backend staleness checker reads
  // from this table directly. No manual subscription management needed.

  return {
    activeCards: displayedCards,
    setActiveCards,
    isAddingCardInProgress,
    addCardToWorkspace,
    clearWorkspace,
    removeCardsBySymbol,
    stockDataCallbacks,
    uniqueSymbolsInWorkspace,
    exchangeStatuses,
    onGenericInteraction,
    isSelectionMode,
    setIsSelectionMode,
    selectedDataItems,
    handleToggleItemSelection,
    createCustomStaticCard,
    sortConfig,
    setSortConfig,
    onDragEnd,
  };
}
