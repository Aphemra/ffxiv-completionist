import { buildQuestIndex, type CollectionSnapshot } from './questIndex';
import { patchTitle } from './patchTitles';
import msqLevelBands from './data/quests/msq-level-bands.json';
import type { StartingCity } from './characterProfile';
import { scopeStartingRoute } from './startingRoute';

const levelBandsByPatch: Partial<Record<string, CollectionSnapshot['questlines']>> = msqLevelBands;

const msqSnapshots = import.meta.glob<CollectionSnapshot>('./data/quests/msq/*.json', {
  eager: true,
  import: 'default',
});
const otherSnapshots = import.meta.glob<CollectionSnapshot>([
  './data/quests/*/*.json', '!./data/quests/msq/*.json',
], { import: 'default' });

export const msqIndex = buildQuestIndex(Object.values(msqSnapshots).map((snapshot) => {
  const patch = snapshot.patch ?? '2.0';
  return {
    ...snapshot,
    category: 'msq',
    title: patchTitle(patch),
    questlines: snapshot.questlines ?? levelBandsByPatch[patch],
  };
}));

const categoryIndexes = new Map<string, Promise<ReturnType<typeof buildQuestIndex>>>();

export function loadQuestCategory(category: string, city?: StartingCity) {
  if (category === 'msq') {
    if (!city) return unscopedMsq;
    let scoped = msqByCity.get(city);
    if (!scoped) {
      scoped = Promise.resolve(buildQuestIndex([...msqIndex.collectionsById.values()]
        .map((collection) => scopeStartingRoute(collection, city))));
      msqByCity.set(city, scoped);
    }
    return scoped;
  }
  const existing = categoryIndexes.get(category);
  if (existing) return existing;

  const prefix = `./data/quests/${category}/`;
  const pending = Promise.all(
    Object.entries(otherSnapshots)
      .filter(([path]) => path.startsWith(prefix))
      .map(async ([, load]) => ({ ...await load(), category })),
  ).then(buildQuestIndex).catch((error) => {
    categoryIndexes.delete(category);
    throw error;
  });
  categoryIndexes.set(category, pending);
  return pending;
}

const msqByCity = new Map<StartingCity, Promise<typeof msqIndex>>();
const unscopedMsq = Promise.resolve(msqIndex);

export async function loadQuestIndex(city?: StartingCity) {
  const categories = new Set(Object.keys(otherSnapshots).map((path) => path.split('/')[3]));
  const indexes = await Promise.all(['msq', ...categories].map((category) => loadQuestCategory(category, city)));
  return buildQuestIndex(indexes.flatMap((index) => [...index.collectionsById.values()]));
}
