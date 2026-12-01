import type { buildQuestIndex } from './questIndex.js';

export const questFilterFields = {
  completion: 'Completion',
  category: 'Quest type',
  expansion: 'Expansion',
  zone: 'Starting zone',
  unlock: 'Unlock type',
} as const;

export type QuestFilters = Partial<Record<keyof typeof questFilterFields, string>>;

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

  function filterValues(entry: typeof entries[number], details?: QuestFilterDetails | null) {
    const { quest, collections } = entry;
    const detail = details?.[quest.rowId];
    return {
      category: collections.map(({ category }) => category),
      expansion: collections.flatMap(({ expansion, category, startingCities }) =>
        expansion ? [expansion] : category === 'msq' && startingCities?.length ? ['A Realm Reborn'] : [],
      ).concat(detail?.expansion ?? quest.facets?.expansion ?? []),
      zone: [detail?.start?.location?.zone ?? quest.facets?.startingZone ?? ''],
      unlock: detail?.unlocks?.map(({ type }) => type) ?? [],
    };
  }

  function options(details?: QuestFilterDetails | null) {
    const values = { category: new Set<string>(), expansion: new Set<string>(),
      zone: new Set<string>(), unlock: new Set<string>() };
    for (const entry of entries) {
      for (const [field, choices] of Object.entries(filterValues(entry, details))) {
        for (const choice of choices) if (choice) values[field as keyof typeof values].add(choice);
      }
    }
    const sorted = (choices: Set<string>) => [...choices].sort((a, b) => a.localeCompare(b));
    return {
      completion: ['complete', 'incomplete'],
      category: sorted(values.category), expansion: sorted(values.expansion),
      zone: sorted(values.zone), unlock: sorted(values.unlock),
    };
  }

  function search(query: string, filters: QuestFilters = {}, completed?: ReadonlySet<number>, details?: QuestFilterDetails | null) {
    const normalized = normalizeQuestSearch(query);
    if (!normalized && !Object.values(filters).some(Boolean)) return [];
    const terms = normalized ? normalized.split(' ') : [];
    return entries.flatMap((entry) => {
      const { quest, name } = entry;
      if (!terms.every((term) => name.includes(term))) return [];
      if (filters.completion && Boolean(completed?.has(quest.rowId)) !== (filters.completion === 'complete')) return [];
      const values = filterValues(entry, details);
      for (const field of ['category', 'expansion', 'zone', 'unlock'] as const) {
        if (filters[field] && !values[field].includes(filters[field])) return [];
      }
      const rank = name === normalized ? 0 : name.startsWith(normalized) ? 1 : 2;
      return [{ quest, rank }];
    }).sort((a, b) =>
      a.rank - b.rank || a.quest.name.localeCompare(b.quest.name) || a.quest.rowId - b.quest.rowId,
    ).map(({ quest }) => quest);
  }

  return { search, labels, options };
}
