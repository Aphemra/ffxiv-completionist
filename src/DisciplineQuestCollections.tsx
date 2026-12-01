import { QuestList, type QuestListRow } from './QuestList';

interface QuestCollection {
  id: string;
  title: string;
  series?: string;
  quests: QuestListRow[];
}

const categories = {
  classes: import.meta.glob<QuestCollection>('./data/quests/classes/*.json', { eager: true, import: 'default' }),
  jobs: import.meta.glob<QuestCollection>('./data/quests/jobs/*.json', { eager: true, import: 'default' }),
  roles: import.meta.glob<QuestCollection>('./data/quests/roles/*.json', { eager: true, import: 'default' }),
  crafting: import.meta.glob<QuestCollection>('./data/quests/crafting/*.json', { eager: true, import: 'default' }),
  gathering: import.meta.glob<QuestCollection>('./data/quests/gathering/*.json', { eager: true, import: 'default' }),
};

const deliverySnapshots = Object.values(import.meta.glob<QuestCollection>('./data/quests/deliveries/*.json', {
  eager: true, import: 'default',
}));
const deliverySeries = [...new Set(deliverySnapshots.map(({ series }) => series))];

function QuestCollectionList({ collections }: { collections: QuestCollection[] }) {
  return [...collections].sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title, quests }) => (
    <details className="quest-collection" key={id}>
      <summary>{title} ({quests.length})</summary>
      <QuestList quests={quests} />
    </details>
  ));
}

export default function DisciplineQuestCollections({ category }: { category: keyof typeof categories | 'deliveries' }) {
  if (category !== 'deliveries') {
    return <QuestCollectionList collections={Object.values(categories[category])} />;
  }

  return deliverySeries.map((series) => (
    <details className="quest-collection" key={series}>
      <summary>{series}</summary>
      <QuestCollectionList collections={deliverySnapshots.filter((collection) => collection.series === series)} />
    </details>
  ));
}
