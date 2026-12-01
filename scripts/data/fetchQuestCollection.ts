import { jobRoleDefinitions } from './jobRoleDefinitions.js';
import { classSideDefinitions } from './classSideDefinitions.js';
import { tradeQuestDefinitions } from './tradeQuestDefinitions.js';
import { storyQuestDefinitions } from './storyQuestDefinitions.js';
import { createLinkedQuestCollection, refreshLinkedQuestCollection } from './linkedQuestCollection.js';

export const jobRoleCollections = jobRoleDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export const classSideCollections = classSideDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export const tradeQuestCollections = tradeQuestDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export const storyQuestCollections = storyQuestDefinitions.map(({ filename, rows, ...metadata }) =>
  createLinkedQuestCollection(filename, metadata, rows),
);

export const questCollections = [
  ...jobRoleCollections, ...classSideCollections, ...tradeQuestCollections, ...storyQuestCollections,
];

const categoryFolders = {
  job: 'jobs', role: 'roles', class: 'classes', side: 'side',
  crafting: 'crafting', gathering: 'gathering', delivery: 'deliveries',
  relic: 'relics', society: 'societies', 'side-story': 'side-stories',
} as const;

export async function fetchQuestCollection(category: keyof typeof categoryFolders, slug: string) {
  const filename = `${categoryFolders[category]}/${slug}.json`;
  const collection = questCollections.find((candidate) => candidate.filename === filename);
  if (!collection) throw new Error(`Unknown ${category} collection: ${slug}.`);
  const snapshot = await refreshLinkedQuestCollection(collection);
  return { filename: collection.filename, snapshot };
}
