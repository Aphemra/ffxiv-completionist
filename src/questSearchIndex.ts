import { isQuestCompleted, questCompletionCounts, type buildQuestIndex } from './questIndex.js';
import { questStartingRegion } from './questRegions.js';

export const expansionOrder = [
  'A Realm Reborn', 'Heavensward', 'Stormblood', 'Shadowbringers', 'Endwalker', 'Dawntrail',
];

export const journalCategories = [
  ['msq', 'Main Scenario'], ['classes', 'Classes'], ['jobs', 'Jobs'], ['roles', 'Roles'],
  ['crafting', 'Crafting'], ['gathering', 'Gathering'], ['deliveries', 'Delivery questlines'],
  ['side', 'Side quests'], ['side-stories', 'Side stories'], ['relics', 'Relics'], ['societies', 'Allied societies'],
] as const;

export const questFilterFields = {
  category: 'Quest type',
  expansion: 'Expansion',
  patch: 'Patch',
  region: 'Starting region',
  zone: 'Starting zone',
  unlock: 'Unlock type',
} as const;

export type QuestFilters = Partial<Record<keyof typeof questFilterFields, string>>;

export interface QuestBrowseTarget {
  category: string;
  collectionId: string;
  questlineId?: string;
  startingCity?: string;
}

export interface QuestBrowseLink {
  label: string;
  target: QuestBrowseTarget;
}

export type QuestFilterDetails = Readonly<Record<string, {
  expansion?: string;
  start?: { location?: { zone: string } };
  unlocks?: { type: string }[];
}>>;

export function normalizeQuestSearch(value: string) {
  return value.normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function buildQuestSearch(index: ReturnType<typeof buildQuestIndex>) {
  const entries = [...index.questsById.values()].map((quest) => {
    const collections = (index.membershipsByRowId.get(quest.rowId) ?? []).map(({ collectionId }) =>
      index.collectionsById.get(collectionId)!,
    );
    const titles = collections.map(({ title }) => title);
    const context = [...new Set([
      ...titles, ...(quest.startingCities ?? []), quest.facets?.startingZone,
    ].filter(Boolean))].join(' · ');
    return { quest, collections, context, name: normalizeQuestSearch(quest.name) };
  });
  const counts = new Map<string, number>();
  const contextKey = ({ name, context }: typeof entries[number]) => JSON.stringify([name, context]);
  for (const entry of entries) {
    const key = contextKey(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const labels = new Map(entries.map((entry) => [
    entry.quest.rowId,
    (counts.get(contextKey(entry)) ?? 0) > 1
      ? `${entry.context} · Quest #${entry.quest.rowId}` : entry.context,
  ]));
  const browseLinks = new Map(entries.map(({ quest }) => [
    quest.rowId,
    (index.membershipsByRowId.get(quest.rowId) ?? []).flatMap(({ collectionId, questlineIds }) => {
      const collection = index.collectionsById.get(collectionId)!;
      const target = {
        category: collection.category,
        collectionId,
        ...(quest.startingCities?.length === 1 ? { startingCity: quest.startingCities[0] } : {}),
      };
      return [
        {
          label: collection.title,
          target: collection.category === 'msq' && questlineIds.length
            ? { ...target, questlineId: questlineIds[0] } : target,
        },
        ...questlineIds.map((questlineId) => ({
          label: index.questlinesById.get(questlineId)!.title,
          target: { ...target, questlineId },
        })),
      ];
    }),
  ]));

  function filterValues(entry: typeof entries[number], details?: QuestFilterDetails | null) {
    const { quest, collections } = entry;
    const detail = details?.[quest.rowId];
    const zone = detail?.start?.location?.zone ?? quest.facets?.startingZone ?? '';
    return {
      category: collections.map(({ category }) => category),
      expansion: collections.flatMap(({ expansion, category, startingCities }) =>
        expansion ? [expansion] : category === 'msq' && startingCities?.length ? ['A Realm Reborn'] : [],
      ).concat(detail?.expansion ?? quest.facets?.expansion ?? []),
      patch: collections.flatMap(({ category, patch, startingCities }) =>
        category === 'msq' ? patch ? [patch] : startingCities?.length ? ['2.0'] : [] : [],
      ),
      region: [questStartingRegion(zone)],
      zone: [zone],
      unlock: detail?.unlocks?.map(({ type }) => type) ?? [],
    };
  }

  function options(details?: QuestFilterDetails | null, filters: QuestFilters = {}) {
    const values = { category: new Set<string>(), expansion: new Set<string>(),
      patch: new Set<string>(), region: new Set<string>(), zone: new Set<string>(), unlock: new Set<string>() };
    for (const entry of entries) {
      const facets = filterValues(entry, details);
      for (const [field, choices] of Object.entries(facets)) {
        if (field === 'patch' && (!filters.expansion || !facets.expansion.includes(filters.expansion))) continue;
        if (field === 'zone' && (!filters.region || !facets.region.includes(filters.region))) continue;
        for (const choice of choices) if (choice) values[field as keyof typeof values].add(choice);
      }
    }
    const sorted = (choices: Set<string>) => [...choices].sort((a, b) => a.localeCompare(b));
    return {
      category: sorted(values.category),
      expansion: [...expansionOrder.filter((name) => values.expansion.has(name)),
        ...sorted(values.expansion).filter((name) => !expansionOrder.includes(name))],
      patch: [...values.patch].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
      region: sorted(values.region),
      zone: sorted(values.zone), unlock: sorted(values.unlock),
    };
  }

  function search(query: string, filters: QuestFilters = {}, completed?: ReadonlySet<number>, details?: QuestFilterDetails | null, hideCompleted = false) {
    const normalized = normalizeQuestSearch(query);
    if (!normalized && !Object.values(filters).some(Boolean)) return [];
    const terms = normalized ? normalized.split(' ') : [];
    return entries.flatMap((entry) => {
      const { quest, name } = entry;
      if (!terms.every((term) => name.includes(term))) return [];
      if (hideCompleted && completed && isQuestCompleted(quest, completed)) return [];
      const values = filterValues(entry, details);
      for (const field of ['category', 'expansion', 'patch', 'region', 'zone', 'unlock'] as const) {
        if (filters[field] && !values[field].includes(filters[field])) return [];
      }
      return [quest];
    }).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name) || a.rowId - b.rowId);
  }

  function completionCounts(completed: ReadonlySet<number>) {
    return questCompletionCounts(index.questsById.values(), completed);
  }

  return { search, labels, options, browseLinks, completionCounts };
}
