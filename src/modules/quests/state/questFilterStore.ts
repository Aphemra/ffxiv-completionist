import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { QuestFamily } from '../utilities/questPresentation';

import type {
  QuestNavigationScope,
  QuestNavigationTarget,
} from '../utilities/questNavigation';

interface QuestFilterState {
  categoryFilter: QuestFamily;

  primaryFilter: string;
  secondaryFilter: string;

  navigationScope: QuestNavigationScope | null;

  showCompleted: boolean;

  setCategoryFilter: (category: QuestFamily) => void;
  setPrimaryFilter: (value: string) => void;
  setSecondaryFilter: (value: string) => void;
  setShowCompleted: (showCompleted: boolean) => void;

  setQuestLocation: (target: QuestNavigationTarget) => void;

  clearNavigationScope: () => void;

  resetFilters: () => void;
}

const DEFAULT_FILTERS = {
  categoryFilter: 'msq' as const,

  primaryFilter: 'all',
  secondaryFilter: 'all',

  navigationScope: null,

  showCompleted: true,
};

export const useQuestFilterStore = create<QuestFilterState>()(
  persist(
    (set) => ({
      ...DEFAULT_FILTERS,

      setCategoryFilter: (categoryFilter) => {
        set({
          categoryFilter,
          primaryFilter: 'all',
          secondaryFilter: 'all',
          navigationScope: null,
        });
      },

      setPrimaryFilter: (primaryFilter) => {
        set({
          primaryFilter,
          secondaryFilter: 'all',
          navigationScope: null,
        });
      },

      setSecondaryFilter: (secondaryFilter) => {
        set({
          secondaryFilter,
          navigationScope: null,
        });
      },

      setShowCompleted: (showCompleted) => {
        set({ showCompleted });
      },

      setQuestLocation: (target) => {
        set({
          categoryFilter: target.categoryFilter,
          primaryFilter: target.primaryFilter,
          secondaryFilter: target.secondaryFilter,
          navigationScope: target.navigationScope,
        });
      },

      clearNavigationScope: () => {
        set({
          navigationScope: null,
        });
      },

      resetFilters: () => {
        set(DEFAULT_FILTERS);
      },
    }),
    {
      name: 'ffxiv-completionist-quest-filters',
      version: 2,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
