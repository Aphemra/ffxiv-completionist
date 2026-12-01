import { QuestDetailsProvider } from './QuestDetails';
import { lazy, useState } from 'react';
import { msqIndex } from './questCatalog';
import { DeferredQuestPanel } from './DeferredQuestPanel';
import { MsqCollections } from './MsqCollections';
import { QuestList } from './QuestList';
import { QuestProgressProvider } from './QuestProgress';
import { QuestSearch } from './QuestSearch';
import { QuestBrowseProgress, useCollectionProgress } from './QuestBrowseProgress';

const SideQuestCollections = lazy(() => import('./SideQuestCollections'));
const StoryQuestCollections = lazy(() => import('./StoryQuestCollections'));
const DisciplineQuestCollections = lazy(() => import('./DisciplineQuestCollections'));
const arr = [...msqIndex.collectionsById.values()].find(({ startingCities }) => startingCities?.length);
if (!arr) throw new Error('Missing ARR starting-city collection.');
const arrCollection = arr;

const disciplinePanels = [
  ['classes', 'Class quests'],
  ['jobs', 'Job quests'],
  ['roles', 'Role quests'],
  ['crafting', 'Crafting quests'],
  ['gathering', 'Gathering quests'],
  ['deliveries', 'Delivery questlines'],
] as const;

export function App() {
  return <QuestProgressProvider><QuestDetailsProvider><QuestBrowser /></QuestDetailsProvider></QuestProgressProvider>;
}

function QuestBrowser() {
  const { label } = useCollectionProgress();
  const [startingCity, setStartingCity] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const arrQuests = arrCollection.quests.filter((quest) => quest.startingCities?.includes(startingCity));

  return (
    <main>
      <h1>FFXIV Completionist</h1>
      <QuestSearch onActiveChange={setSearchActive} />
      <div hidden={searchActive}>
        <QuestBrowseProgress>
          <details className="quest-preview">
            <summary>{arrCollection.title} ({label(startingCity ? arrQuests : arrCollection.quests)})</summary>
            <p>
              <label>
                Starting city{' '}
                <select value={startingCity} onChange={(event) => setStartingCity(event.target.value)}>
                  <option value="">Select a city</option>
                  {arrCollection.startingCities?.map((city) => <option key={city}>{city}</option>)}
                </select>
              </label>
            </p>
            {startingCity && <QuestList quests={arrQuests} />}
          </details>
          <MsqCollections />
          {disciplinePanels.map(([category, title]) => (
            <DeferredQuestPanel key={category} title={title}><DisciplineQuestCollections category={category} /></DeferredQuestPanel>
          ))}
          <DeferredQuestPanel title="Side quests"><SideQuestCollections /></DeferredQuestPanel>
          <DeferredQuestPanel title="Relics"><StoryQuestCollections category="relics" /></DeferredQuestPanel>
          <DeferredQuestPanel title="Allied societies"><StoryQuestCollections category="societies" /></DeferredQuestPanel>
          <DeferredQuestPanel title="Side stories"><StoryQuestCollections category="side-stories" /></DeferredQuestPanel>
        </QuestBrowseProgress>
      </div>
    </main>
  );
}
