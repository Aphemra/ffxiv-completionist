import { useState } from 'react';

interface SideCollection {
  id: string;
  title: string;
  quests: { rowId: number; name: string; level: number; facets?: { startingZone?: string } }[];
}

const regions = Object.values(import.meta.glob<SideCollection>('./data/side/*.json', {
  eager: true,
  import: 'default',
})).sort((a, b) => a.title.localeCompare(b.title));

export default function SideQuestCollections() {
  const [regionId, setRegionId] = useState('');
  const region = regions.find(({ id }) => id === regionId);
  return (
    <>
      <p>
        <label>
          Region{' '}
          <select value={regionId} onChange={(event) => setRegionId(event.target.value)}>
            <option value="">Select a region</option>
            {regions.map(({ id, title }) => (
              <option key={id} value={id}>{title.replace(/ Sidequests$/i, '')}</option>
            ))}
          </select>
        </label>
      </p>
      {region && (
        <ol>
          {region.quests.map(({ rowId, name, level, facets }) => (
            <li key={rowId}>
              {name} · Level {level}{facets?.startingZone && ` · ${facets.startingZone}`}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
