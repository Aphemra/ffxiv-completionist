import { use, useState } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';

export default function SideQuestCollections() {
  const [regionId, setRegionId] = useState('');
  const { collectionsById } = use(loadQuestCategory('side'));
  const regions = [...collectionsById.values()].sort((a, b) => a.title.localeCompare(b.title));
  const region = collectionsById.get(regionId);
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
