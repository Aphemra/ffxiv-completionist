import { jobRoleDefinitions } from './jobRoleDefinitions.js';
import { classSideDefinitions } from './classSideDefinitions.js';
import { createLinkedQuestCollection, refreshLinkedQuestCollection } from './linkedQuestCollection.js';

export const jobRoleCollections = jobRoleDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export const classSideCollections = classSideDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

const categoryFolders = { job: 'jobs', role: 'roles', class: 'classes', side: 'side' } as const;

export async function fetchQuestCollection(category: keyof typeof categoryFolders, slug: string) {
  const filename = `${categoryFolders[category]}/${slug}.json`;
  const collection = [...jobRoleCollections, ...classSideCollections].find((candidate) => candidate.filename === filename);
  if (!collection) throw new Error(`Unknown ${category} collection: ${slug}.`);
  const snapshot = await refreshLinkedQuestCollection(collection);
  return { filename: collection.filename, snapshot };
}
