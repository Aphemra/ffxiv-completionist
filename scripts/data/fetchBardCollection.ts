import { normalizeQuest, requestQuestData, writeQuestData } from './xivapiQuest.js';

const pins = {
  version: 'c3f948214b90e498',
  schema: 'exdschema@2:rev:cf037c37eff351db4d1ca5952e10cc08c131b828',
  language: 'en',
};

// The reviewed Bard quest order, including quests that share a level.
const rowIds = [
  66621, 66622, 66623, 66624, 66625, 66626,
  67249, 67250, 67251, 67252, 67253, 67254,
  68426, 68427, 68428, 68429, 68430, 68750,
];

export async function fetchBardCollection() {
  const data = await requestQuestData('', pins, rowIds.join(','));
  if (!('rows' in data) || !Array.isArray(data.rows) || data.rows.length !== rowIds.length) {
    throw new Error(`Expected ${rowIds.length} Bard quest rows from XIVAPI.`);
  }

  const rows: unknown[] = data.rows;
  const quests = rowIds.map((rowId) => {
    const row = rows.find((entry) =>
      typeof entry === 'object' && entry !== null && 'row_id' in entry && entry.row_id === rowId,
    );
    return normalizeQuest(row, rowId);
  });

  const collection = {
    id: 'bard-job-quests',
    title: 'Bard Quests',
    source: { provider: 'xivapi', sheet: 'Quest', ...pins },
    quests,
  };
  await writeQuestData('bard-job-quests.json', collection);
  return collection;
}
