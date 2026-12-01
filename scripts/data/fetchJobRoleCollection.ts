import { jobRoleDefinitions } from './jobRoleDefinitions.js';
import { createLinkedQuestCollection, refreshLinkedQuestCollection } from './linkedQuestCollection.js';

export const jobRoleCollections = jobRoleDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export async function fetchJobRoleCollection(category: 'jobs' | 'roles', slug: string) {
  const collection = jobRoleCollections.find((candidate) => candidate.filename === `${category}/${slug}.json`);
  if (!collection) throw new Error(`Unknown ${category === 'jobs' ? 'job' : 'role'} collection: ${slug}.`);
  const snapshot = await refreshLinkedQuestCollection(collection);
  return { filename: collection.filename, snapshot };
}
