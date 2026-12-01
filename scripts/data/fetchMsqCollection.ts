import { msqDefinitions } from './msqDefinitions.js';
import { fetchQuestRows, readQuestData, writeQuestData, type QuestPins } from './xivapiQuest.js';

export const msqCollections = msqDefinitions.map(({ rows, ...metadata }) => {
  const filename = `msq/${metadata.patch}.json`;
  const rowIds = rows.map(([rowId]) => rowId);

  return {
    filename,
    patch: metadata.patch,
    rowIds,
    async build(pins: QuestPins) {
      const quests = [];
      const batchSize = 20;
      for (let index = 0; index < rows.length; index += batchSize) {
        const batch = rows.slice(index, index + batchSize);
        const fetched = await fetchQuestRows(rowIds.slice(index, index + batchSize), pins);
        quests.push(...fetched.map((quest, offset) => ({
          ...quest,
          previousRowIds: batch[offset][1],
          nextRowIds: batch[offset][2],
        })));
      }

      return {
        ...metadata,
        source: { provider: 'xivapi', sheet: 'Quest', ...pins },
        quests,
      };
    },
  };
});

export async function fetchMsqCollection(patch: string) {
  const collection = msqCollections.find((candidate) => candidate.patch === patch);
  if (!collection) throw new Error(`Unknown MSQ patch: ${patch}. Use fetch:arr for patch 2.0.`);
  const { source: { version, schema, language } } =
    await readQuestData<{ source: QuestPins }>(collection.filename);
  const snapshot = await collection.build({ version, schema, language });
  await writeQuestData(collection.filename, snapshot);
  return snapshot;
}
