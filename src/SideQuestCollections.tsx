import { use, useState } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';
import type { IndexedCollection, QuestListRow } from './questIndex';

function RegionalQuestList({ region, questsById }: {
  region: IndexedCollection;
  questsById: ReadonlyMap<number, QuestListRow>;
}) {
  const [questlineId, setQuestlineId] = useState('');
  const questlines = region.questlines ?? [];
  const questline = questlines.find(({ id }) => id === questlineId);
  const quests = questline ? questline.rowIds.map((rowId) => {
    const quest = questsById.get(rowId);
    if (!quest) throw new Error(`Missing indexed quest row ${rowId}.`);
    return quest;
  }) : region.quests;

  return (
    <>
      {questlines.length > 0 && (
        <p>
          <label>
            Questline{' '}
            <select value={questlineId} onChange={(event) => setQuestlineId(event.currentTarget.value)}>
              <option value="">All regional quests ({region.quests.length})</option>
              {questlines.map(({ id, title, rowIds }) => (
                <option key={id} value={id}>{title} ({rowIds.length})</option>
              ))}
            </select>
          </label>
        </p>
      )}
      <QuestList quests={quests} showStartingZone />
    </>
  );
}

export default function SideQuestCollections() {
  const [regionId, setRegionId] = useState('');
  const { collectionsById, questsById } = use(loadQuestCategory('side'));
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
      {region && <RegionalQuestList key={region.id} region={region} questsById={questsById} />}
    </>
  );
}
