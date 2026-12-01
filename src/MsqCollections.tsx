import { QuestList } from './QuestList';
import { msqIndex } from './questCatalog';
import { useCollectionProgress } from './QuestBrowseProgress';

const snapshots = [...msqIndex.collectionsById.values()]
  .filter((collection) => collection.patch && collection.patch !== '2.0')
  .sort((a, b) => (a.patch ?? '').localeCompare(b.patch ?? '', 'en', { numeric: true }));

const expansions = [...new Set(snapshots.map(({ expansion }) => expansion))].map((expansion) => ({
  expansion,
  patches: snapshots.filter((snapshot) => snapshot.expansion === expansion),
}));

export function MsqCollections() {
  const { label } = useCollectionProgress();
  return (
    <section aria-label="Main scenario quests after patch 2.0">
      {expansions.map(({ expansion, patches }) => (
        <details className="quest-preview" key={expansion}>
          <summary>{expansion}{expansion === 'A Realm Reborn' ? ' patch quests' : ' MSQ'} ({label(patches.flatMap(({ quests }) => quests))})</summary>
          {patches.map(({ id, patch, quests }) => (
            <details className="quest-collection" key={id}>
              <summary>Patch {patch} ({label(quests)})</summary>
              <QuestList quests={quests} />
            </details>
          ))}
        </details>
      ))}
    </section>
  );
}
