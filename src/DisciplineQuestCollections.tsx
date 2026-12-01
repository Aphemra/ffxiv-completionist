interface QuestCollection {
  id: string;
  title: string;
  series?: string;
  quests: { rowId: number; name: string; level: number }[];
}

const categories = [
  {
    title: 'Class quests',
    snapshots: import.meta.glob<QuestCollection>('./data/classes/*.json', { eager: true, import: 'default' }),
  },
  {
    title: 'Job quests',
    snapshots: import.meta.glob<QuestCollection>('./data/jobs/*.json', { eager: true, import: 'default' }),
  },
  {
    title: 'Role quests',
    snapshots: import.meta.glob<QuestCollection>('./data/roles/*.json', { eager: true, import: 'default' }),
  },
  {
    title: 'Crafting quests',
    snapshots: import.meta.glob<QuestCollection>('./data/crafting/*.json', { eager: true, import: 'default' }),
  },
  {
    title: 'Gathering quests',
    snapshots: import.meta.glob<QuestCollection>('./data/gathering/*.json', { eager: true, import: 'default' }),
  },
];

const deliverySnapshots = Object.values(import.meta.glob<QuestCollection>('./data/deliveries/*.json', {
  eager: true, import: 'default',
}));
const deliverySeries = [...new Set(deliverySnapshots.map(({ series }) => series))];

function QuestCollectionList({ collections }: { collections: QuestCollection[] }) {
  return [...collections].sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title, quests }) => (
    <details className="quest-collection" key={id}>
      <summary>{title} ({quests.length})</summary>
      <ol>
        {quests.map(({ rowId, name, level }) => (
          <li key={rowId}>{name} · Level {level}</li>
        ))}
      </ol>
    </details>
  ));
}

export function DisciplineQuestCollections() {
  return (
    <>
      {categories.map(({ title, snapshots }) => (
        <details className="quest-preview" key={title}>
          <summary>{title}</summary>
          <QuestCollectionList collections={Object.values(snapshots)} />
        </details>
      ))}
      <details className="quest-preview">
        <summary>Delivery questlines</summary>
        {deliverySeries.map((series) => (
          <details className="quest-collection" key={series}>
            <summary>{series}</summary>
            <QuestCollectionList collections={deliverySnapshots.filter((collection) => collection.series === series)} />
          </details>
        ))}
      </details>
    </>
  );
}
