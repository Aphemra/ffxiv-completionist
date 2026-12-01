import { use } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';
import type { IndexedCollection } from './questIndex';

function QuestCollectionList({ collections }: { collections: IndexedCollection[] }) {
  return [...collections].sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title, quests }) => (
    <details className="quest-collection" key={id}>
      <summary>{title} ({quests.length})</summary>
      <QuestList quests={quests} />
    </details>
  ));
}

export default function DisciplineQuestCollections({ category }: { category: 'classes' | 'jobs' | 'roles' | 'crafting' | 'gathering' | 'deliveries' }) {
  const collections = [...use(loadQuestCategory(category)).collectionsById.values()];
  if (category !== 'deliveries') {
    return <QuestCollectionList collections={collections} />;
  }

  const deliverySeries = [...new Set(collections.map(({ series }) => series))];
  return deliverySeries.map((series) => (
    <details className="quest-collection" key={series}>
      <summary>{series}</summary>
      <QuestCollectionList collections={collections.filter((collection) => collection.series === series)} />
    </details>
  ));
}
