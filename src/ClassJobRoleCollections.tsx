interface QuestCollection {
  id: string;
  title: string;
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
];

export function ClassJobRoleCollections() {
  return categories.map(({ title, snapshots }) => (
    <details className="quest-preview" key={title}>
      <summary>{title}</summary>
      {Object.values(snapshots).sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title, quests }) => (
        <details className="quest-collection" key={id}>
          <summary>{title} ({quests.length})</summary>
          <ol>
            {quests.map(({ rowId, name, level }) => (
              <li key={rowId}>{name} · Level {level}</li>
            ))}
          </ol>
        </details>
      ))}
    </details>
  ));
}
