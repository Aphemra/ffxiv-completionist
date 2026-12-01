import { arrQuestGraph } from './arrQuestGraph.js';
import { fetchQuestRows, readCollectionPins, writeQuestData, type QuestPins } from './xivapiQuest.js';

const initialPins = {
  version: 'c3f948214b90e498',
  schema: 'exdschema@2:rev:cf037c37eff351db4d1ca5952e10cc08c131b828',
  language: 'en',
};

const startingCities = [
  { name: 'Gridania', firstRowId: 65621 },
  { name: 'Limsa Lominsa', firstRowId: 65644 },
  { name: "Ul'dah", firstRowId: 66104 },
];

export const arrCollectionFile = 'msq/2.0.json';

function buildRoutes() {
  const order = new Map(arrQuestGraph.map(([rowId], index) => [rowId, index]));
  const nextRows = new Map(arrQuestGraph);
  if (order.size !== arrQuestGraph.length) {
    throw new Error('The ARR quest graph must contain unique row IDs.');
  }
  for (const [rowId, nextRowIds] of arrQuestGraph) {
    for (const nextRowId of nextRowIds) {
      if ((order.get(nextRowId) ?? -1) <= order.get(rowId)!) {
        throw new Error(`Invalid ARR quest link from ${rowId} to ${nextRowId}.`);
      }
    }
  }

  const routes = startingCities.map(({ name, firstRowId }) => {
    const reachable = new Set<number>();
    const pending = [firstRowId];
    while (pending.length) {
      const rowId = pending.pop()!;
      if (reachable.has(rowId)) continue;
      const next = nextRows.get(rowId);
      if (!next) throw new Error(`Missing ARR quest row ${rowId}.`);
      reachable.add(rowId);
      pending.push(...next);
    }
    if (!reachable.has(70058)) {
      throw new Error(`The ${name} route does not reach the final patch 2.0 quest.`);
    }
    return { name, reachable };
  });

  return arrQuestGraph.map(([rowId, nextRowIds]) => {
    const cities = routes.filter(({ reachable }) => reachable.has(rowId)).map(({ name }) => name);
    if (!cities.length) throw new Error(`ARR quest ${rowId} has no starting-city route.`);
    return { rowId, nextRowIds, startingCities: cities };
  });
}

export async function buildArrCollection(pins: QuestPins) {
  const graph = buildRoutes();
  const quests = [];
  const batchSize = 20;

  for (let index = 0; index < graph.length; index += batchSize) {
    const batch = graph.slice(index, index + batchSize);
    const rows = await fetchQuestRows(batch.map(({ rowId }) => rowId), pins);
    quests.push(...rows.map(({ rewards, ...row }, offset) => ({ ...row, ...batch[offset], rewards })));
  }

  const collection = {
    id: 'arr-2-0-msq',
    title: 'A Realm Reborn 2.0 MSQ',
    source: { provider: 'xivapi', sheet: 'Quest', ...pins },
    startingCities: startingCities.map(({ name }) => name),
    quests,
  };
  return collection;
}

export async function fetchArrCollection() {
  const collection = await buildArrCollection(await readCollectionPins(arrCollectionFile, initialPins));
  await writeQuestData(arrCollectionFile, collection);
  return collection;
}
