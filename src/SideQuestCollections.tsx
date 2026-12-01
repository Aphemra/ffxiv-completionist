import { use, useState } from 'react';
import { QuestList } from './QuestList';
import { loadQuestCategory } from './questCatalog';
import type { IndexedCollection, QuestListRow } from './questIndex';
import { useCollectionProgress } from './QuestBrowseProgress';

function RegionalQuestList({ region, questsById }: {
  region: IndexedCollection;
  questsById: ReadonlyMap<number, QuestListRow>;
}) {
  const [questlineId, setQuestlineId] = useState('');
  const { label, questlineLabel } = useCollectionProgress();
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
              <option value="">All regional quests ({label(region.quests)})</option>
              {questlines.map(({ id, title, rowIds }) => (
                <option key={id} value={id}>{title} ({questlineLabel(rowIds)})</option>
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
  const { label } = useCollectionProgress();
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
            {regions.map(({ id, title, quests }) => (
              <option key={id} value={id}>{title.replace(/ Sidequests$/i, '')} ({label(quests)})</option>
            ))}
          </select>
        </label>
      </p>
      {region && <RegionalQuestList key={region.id} region={region} questsById={questsById} />}
    </>
  );
}
