import type { StartingCity } from './characterProfile.js';
import type { IndexedCollection } from './questIndex.js';

export function scopeStartingRoute(collection: IndexedCollection, city: StartingCity): IndexedCollection {
  if (collection.category !== 'msq' || !collection.startingCities?.length) return collection;

  const quests = collection.quests.filter(({ startingCities }) => !startingCities?.length || startingCities.includes(city));
  const rowIds = new Set(quests.map(({ rowId }) => rowId));
  const questlines = collection.questlines?.map((line) => ({
    ...line, rowIds: line.rowIds.filter((id) => rowIds.has(id)),
  })).filter((line) => line.rowIds.length > 0);

  return { ...collection, quests, questlines, startingCities: [city] };
}
