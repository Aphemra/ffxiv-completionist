import { useState } from 'react';

interface QuestCollection {
  id: string;
  title: string;
  quests: { rowId: number; name: string; level: number }[];
}

const collections = {
  relics: import.meta.glob<QuestCollection>('./data/relics/*.json', { eager: true, import: 'default' }),
  societies: import.meta.glob<QuestCollection>('./data/societies/*.json', { eager: true, import: 'default' }),
  'side-stories': import.meta.glob<QuestCollection>('./data/side-stories/*.json', { eager: true, import: 'default' }),
};

export default function StoryQuestCollections({ category }: { category: keyof typeof collections }) {
  const [collectionId, setCollectionId] = useState('');
  const options = Object.values(collections[category]).sort((a, b) => a.title.localeCompare(b.title));
  const collection = options.find(({ id }) => id === collectionId);

  return (
    <>
      <p>
        <label>
          Collection{' '}
          <select value={collectionId} onChange={(event) => setCollectionId(event.target.value)}>
            <option value="">Select a collection</option>
            {options.map(({ id, title, quests }) => (
              <option key={id} value={id}>{title} ({quests.length})</option>
            ))}
          </select>
        </label>
      </p>
      {collection && (
        <ol>
          {collection.quests.map(({ rowId, name, level }) => (
            <li key={rowId}>{name} · Level {level}</li>
          ))}
        </ol>
      )}
    </>
  );
}
