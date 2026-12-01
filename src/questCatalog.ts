import { buildQuestIndex, type CollectionSnapshot } from './questIndex';

const msqSnapshots = import.meta.glob<CollectionSnapshot>('./data/quests/msq/*.json', {
  eager: true,
  import: 'default',
});
const otherSnapshots = import.meta.glob<CollectionSnapshot>([
  './data/quests/*/*.json', '!./data/quests/msq/*.json',
], { import: 'default' });

export const msqIndex = buildQuestIndex(Object.values(msqSnapshots).map((snapshot) => ({
  ...snapshot, category: 'msq',
})));

const categoryIndexes = new Map<string, Promise<ReturnType<typeof buildQuestIndex>>>();

export function loadQuestCategory(category: string) {
  if (category === 'msq') return indexedMsq;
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

const indexedMsq = Promise.resolve(msqIndex);

export async function loadQuestIndex() {
  const categories = new Set(Object.keys(otherSnapshots).map((path) => path.split('/')[3]));
  const indexes = await Promise.all([...categories].map(loadQuestCategory));
  return buildQuestIndex([msqIndex, ...indexes].flatMap((index) => [...index.collectionsById.values()]));
}
