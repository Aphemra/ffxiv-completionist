import { use, useState } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';
import { useCollectionProgress } from './QuestBrowseProgress';

export default function StoryQuestCollections({ category }: { category: 'relics' | 'societies' | 'side-stories' }) {
  const [collectionId, setCollectionId] = useState('');
  const { label } = useCollectionProgress();
  const { collectionsById } = use(loadQuestCategory(category));
  const options = [...collectionsById.values()].sort((a, b) => a.title.localeCompare(b.title));
  const collection = collectionsById.get(collectionId);

  return (
    <>
      <p>
        <label>
          Collection{' '}
          <select value={collectionId} onChange={(event) => setCollectionId(event.target.value)}>
            <option value="">Select a collection</option>
            {options.map(({ id, title, quests }) => (
              <option key={id} value={id}>{title} ({label(quests)})</option>
            ))}
          </select>
        </label>
      </p>
      {collection && <QuestList quests={collection.quests} />}
    </>
  );
}
