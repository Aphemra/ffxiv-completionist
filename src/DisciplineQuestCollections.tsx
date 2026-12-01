import { use } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';
import type { IndexedCollection } from './questIndex';
import { useCollectionProgress } from './QuestBrowseProgress';

function QuestCollectionList({ collections }: { collections: IndexedCollection[] }) {
  const { label } = useCollectionProgress();
  return [...collections].sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title, quests }) => (
    <details className="quest-collection" key={id}>
      <summary>{title} ({label(quests)})</summary>
      <QuestList quests={quests} />
    </details>
  ));
}

export default function DisciplineQuestCollections({ category }: { category: 'classes' | 'jobs' | 'roles' | 'crafting' | 'gathering' | 'deliveries' }) {
  const { label } = useCollectionProgress();
  const collections = [...use(loadQuestCategory(category)).collectionsById.values()];
  if (category !== 'deliveries') {
    return <QuestCollectionList collections={collections} />;
  }

  const deliverySeries = [...new Set(collections.map(({ series }) => series))];
  return deliverySeries.map((series) => {
    const branches = collections.filter((collection) => collection.series === series);
    return (
      <details className="quest-collection" key={series}>
        <summary>{series} ({label(branches.flatMap(({ quests }) => quests))})</summary>
        <QuestCollectionList collections={branches} />
      </details>
    );
  });
}
