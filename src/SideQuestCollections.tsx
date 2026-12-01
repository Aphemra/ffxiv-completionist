import { useState } from 'react';
import { QuestList } from './QuestList';

interface SideCollection {
  id: string;
  title: string;
  quests: { rowId: number; name: string; level: number; facets?: { startingZone?: string } }[];
}

const regions = Object.values(import.meta.glob<SideCollection>('./data/quests/side/*.json', {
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
      {region && <QuestList quests={region.quests} showStartingZone />}
    </>
  );
}
