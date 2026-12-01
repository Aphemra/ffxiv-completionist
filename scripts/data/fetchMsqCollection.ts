import { msqDefinitions } from './msqDefinitions.js';
import { createLinkedQuestCollection, refreshLinkedQuestCollection } from './linkedQuestCollection.js';

export const msqCollections = msqDefinitions.map(({ rows, ...metadata }) => ({
  patch: metadata.patch,
  ...createLinkedQuestCollection(`msq/${metadata.patch}.json`, metadata, rows),
}));

export async function fetchMsqCollection(patch: string) {
  const collection = msqCollections.find((candidate) => candidate.patch === patch);
  if (!collection) throw new Error(`Unknown MSQ patch: ${patch}.`);
  return refreshLinkedQuestCollection(collection);
}
