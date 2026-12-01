interface MsqCollection {
  id: string;
  expansion: string;
  patch: string;
  quests: { rowId: number; name: string; level: number }[];
}

const snapshots = Object.values(import.meta.glob<MsqCollection>(['./data/msq/*.json', '!./data/msq/2.0.json'], {
  eager: true,
  import: 'default',
})).sort((a, b) => a.patch.localeCompare(b.patch, 'en', { numeric: true }));

const expansions = [...new Set(snapshots.map(({ expansion }) => expansion))].map((expansion) => ({
  expansion,
  patches: snapshots.filter((snapshot) => snapshot.expansion === expansion),
}));

export function MsqCollections() {
  return (
    <section aria-label="Main scenario quests after patch 2.0">
      {expansions.map(({ expansion, patches }) => (
        <details className="quest-preview" key={expansion}>
          <summary>{expansion}{expansion === 'A Realm Reborn' ? ' patch quests' : ' MSQ'}</summary>
          {patches.map(({ id, patch, quests }) => (
            <details className="quest-collection" key={id}>
              <summary>Patch {patch} ({quests.length})</summary>
              <ol>
                {quests.map(({ rowId, name, level }) => (
                  <li key={rowId}>{name} · Level {level}</li>
                ))}
              </ol>
            </details>
          ))}
        </details>
      ))}
    </section>
  );
}
