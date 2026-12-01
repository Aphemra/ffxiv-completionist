import { fetchQuestRows, readQuestData, writeQuestData, type QuestPins } from './xivapiQuest.js';

export type LinkedQuestRow = readonly [
  rowId: number,
  previousRowIds: readonly number[],
  nextRowIds: readonly number[],
  facets?: {
    expansion?: string;
    startingZone?: string;
    featureQuest?: boolean;
    repeatable?: boolean;
    seasonal?: boolean;
  },
];

export function createLinkedQuestCollection<Metadata extends { id: string; title: string }>(
  filename: string,
  metadata: Metadata,
  rows: readonly LinkedQuestRow[],
) {
  const rowIds = rows.map(([rowId]) => rowId);
  return {
    filename,
    rowIds,
    async build(pins: QuestPins) {
      const quests = [];
      const batchSize = 20;
      for (let index = 0; index < rows.length; index += batchSize) {
        const batch = rows.slice(index, index + batchSize);
        const fetched = await fetchQuestRows(rowIds.slice(index, index + batchSize), pins);
        quests.push(...fetched.map(({ rewards, ...quest }, offset) => {
          const [, previousRowIds, nextRowIds, facets] = batch[offset];
          return { ...quest, previousRowIds, nextRowIds, ...(facets ? { facets } : {}), rewards };
        }));
      }
      return { ...metadata, source: { provider: 'xivapi', sheet: 'Quest', ...pins }, quests };
    },
  };
}

export async function refreshLinkedQuestCollection<T>(collection: {
  filename: string;
  build: (pins: QuestPins) => Promise<T>;
}) {
  const { source: { version, schema, language } } =
    await readQuestData<{ source: QuestPins }>(collection.filename);
  const snapshot = await collection.build({ version, schema, language });
  await writeQuestData(collection.filename, snapshot);
  return snapshot;
}
