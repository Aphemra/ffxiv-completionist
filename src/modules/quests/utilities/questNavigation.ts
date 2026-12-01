import type { Quest, QuestCollection, QuestGroup } from '../data/questSchemas';

import {
  formatExpansionName,
  formatQuestCategory,
  QUEST_FAMILY_OPTIONS,
  questMatchesFamily,
  type QuestFamily,
} from './questPresentation';

export interface QuestNavigationScope {
  collectionId: string;
  groupId?: string;
  label: string;
}

export interface QuestNavigationTarget {
  categoryFilter: QuestFamily;
  primaryFilter: string;
  secondaryFilter: string;
  navigationScope: QuestNavigationScope | null;
}

export interface QuestNavigationLink {
  label: string;
  target: QuestNavigationTarget;
}

export function getQuestNavigationLinks(
  quest: Quest,
  collection: QuestCollection,
  group: QuestGroup,
): QuestNavigationLink[] {
  /*
   * Prefer the quest's native category over overlapping
   * Feature and Repeatable categories.
   *
   * Seasonal quests remain exclusive to Seasonal Events.
   */
  const family =
    QUEST_FAMILY_OPTIONS.find(
      (option) =>
        option.categories.includes(quest.category) &&
        questMatchesFamily(quest, option.value),
    ) ??
    QUEST_FAMILY_OPTIONS.find((option) =>
      questMatchesFamily(quest, option.value),
    );

  if (!family) {
    return [];
  }

  const categoryTarget: QuestNavigationTarget = {
    categoryFilter: family.value,
    primaryFilter: 'all',
    secondaryFilter: 'all',
    navigationScope: null,
  };

  const links: QuestNavigationLink[] = [
    {
      label: family.label,
      target: categoryTarget,
    },
  ];

  let collectionTarget: QuestNavigationTarget;

  if (family.value === 'msq') {
    const expansionId = collection.expansionId ?? quest.expansionId;

    const patch = collection.patch ?? quest.patch;

    if (expansionId) {
      links.push({
        label: formatExpansionName(expansionId),
        target: {
          ...categoryTarget,
          primaryFilter: expansionId,
        },
      });
    }

    collectionTarget = {
      ...categoryTarget,
      primaryFilter: expansionId ?? 'all',
      secondaryFilter: expansionId ? (patch ?? 'all') : 'all',
    };

    links.push({
      label: patch ? `Patch ${patch}` : collection.title,
      target: collectionTarget,
    });
  } else {
    const usesCollectionFilters =
      family.value === 'feature' || family.value === 'repeatable';

    const primaryId = usesCollectionFilters
      ? collection.category
      : collection.filterFacets?.primary.id;

    const primaryLabel = usesCollectionFilters
      ? formatQuestCategory(collection.category)
      : collection.filterFacets?.primary.name;

    const secondaryId = usesCollectionFilters
      ? collection.id
      : collection.filterFacets?.secondary.id;

    if (primaryId && primaryLabel) {
      links.push({
        label: primaryLabel,
        target: {
          ...categoryTarget,
          primaryFilter: primaryId,
        },
      });
    }

    collectionTarget = {
      ...categoryTarget,
      primaryFilter: primaryId ?? 'all',
      secondaryFilter: primaryId ? (secondaryId ?? 'all') : 'all',

      navigationScope: {
        collectionId: collection.id,
        label: collection.title,
      },
    };

    links.push({
      label: collection.title,
      target: collectionTarget,
    });
  }

  /*
   * Only add a subgroup breadcrumb when the collection
   * actually contains multiple groups.
   */
  if (collection.groups.length > 1) {
    links.push({
      label: group.title,
      target: {
        ...collectionTarget,

        navigationScope: {
          collectionId: collection.id,
          groupId: group.id,
          label: group.title,
        },
      },
    });
  }

  return links;
}
