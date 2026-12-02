import { buildQuestIndex, type CollectionSnapshot } from './questIndex';
import { patchTitle } from './patchTitles';
import msqLevelBands from './data/quests/msq-level-bands.json';
import { questProfileKey, scopeStartingRoute, type QuestProfile } from './startingRoute';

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

function loadUnscopedCategory(category: string) {
  if (category === 'msq') return unscopedMsq;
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

const unscopedMsq = Promise.resolve(msqIndex);
const scopedCategories = new Map<string, Promise<typeof msqIndex>>();

export function loadQuestCategory(category: string, profile?: QuestProfile) {
  const base = loadUnscopedCategory(category);
  if (!profile || (category !== 'msq' && category !== 'classes')) return base;
  const key = category + questProfileKey(profile);
  const existing = scopedCategories.get(key);
  if (existing) return existing;

  const scoped = base.then((index) => buildQuestIndex([...index.collectionsById.values()]
    .map((collection) => scopeStartingRoute(collection, profile))
    .filter((collection) => collection.quests.length > 0))).catch((error) => {
    scopedCategories.delete(key);
    throw error;
  });
  scopedCategories.set(key, scoped);
  return scoped;
}

export async function loadQuestIndex(profile?: QuestProfile) {
  const categories = new Set(Object.keys(otherSnapshots).map((path) => path.split('/')[3]));
  const indexes = await Promise.all(['msq', ...categories].map((category) => loadQuestCategory(category, profile)));
  return buildQuestIndex(indexes.flatMap((index) => [...index.collectionsById.values()]));
}
