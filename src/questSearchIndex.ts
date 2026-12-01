import type { buildQuestIndex } from './questIndex.js';

export function normalizeQuestSearch(value: string) {
  return value.normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function buildQuestSearch(index: ReturnType<typeof buildQuestIndex>) {
  const entries = [...index.questsById.values()].map((quest) => {
    const titles = (index.membershipsByRowId.get(quest.rowId) ?? []).map(({ collectionId }) =>
      index.collectionsById.get(collectionId)!.title,
    );
    const context = [...new Set([
      ...titles, ...(quest.startingCities ?? []), quest.facets?.startingZone,
    ].filter(Boolean))].join(' · ');
    return { quest, context, name: normalizeQuestSearch(quest.name) };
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

  function search(query: string) {
    const normalized = normalizeQuestSearch(query);
    if (!normalized) return [];
    const terms = normalized.split(' ');
    return entries.flatMap(({ quest, name }) => {
      if (!terms.every((term) => name.includes(term))) return [];
      const rank = name === normalized ? 0 : name.startsWith(normalized) ? 1 : 2;
      return [{ quest, rank }];
    }).sort((a, b) =>
      a.rank - b.rank || a.quest.name.localeCompare(b.quest.name) || a.quest.rowId - b.quest.rowId,
    ).map(({ quest }) => quest);
  }

  return { search, labels };
}
