import { fetchQuestRows, readCollectionPins, writeQuestData, type QuestPins } from './xivapiQuest.js';

const initialPins = {
  version: 'c3f948214b90e498',
  schema: 'exdschema@2:rev:cf037c37eff351db4d1ca5952e10cc08c131b828',
  language: 'en',
};

// The reviewed Bard quest order, including quests that share a level.
export const bardQuestRowIds = [
  66621, 66622, 66623, 66624, 66625, 66626,
  67249, 67250, 67251, 67252, 67253, 67254,
  68426, 68427, 68428, 68429, 68430, 68750,
];

export async function buildBardCollection(pins: QuestPins) {
  const quests = await fetchQuestRows(bardQuestRowIds, pins);

  const collection = {
    id: 'bard-job-quests',
    title: 'Bard Quests',
    source: { provider: 'xivapi', sheet: 'Quest', ...pins },
    quests,
  };
  return collection;
}

export async function fetchBardCollection() {
  const collection = await buildBardCollection(await readCollectionPins('bard-job-quests.json', initialPins));
  await writeQuestData('bard-job-quests.json', collection);
  return collection;
}
