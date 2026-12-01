import { QuestDetailsProvider } from './QuestDetails';
import { lazy, useState } from 'react';
import arr from './data/quests/msq/2.0.json';
import { DeferredQuestPanel } from './DeferredQuestPanel';
import { MsqCollections } from './MsqCollections';
import { QuestList } from './QuestList';
import { QuestProgressProvider } from './QuestProgress';

const SideQuestCollections = lazy(() => import('./SideQuestCollections'));
const StoryQuestCollections = lazy(() => import('./StoryQuestCollections'));
const DisciplineQuestCollections = lazy(() => import('./DisciplineQuestCollections'));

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
  const [startingCity, setStartingCity] = useState('');
  const arrQuests = arr.quests.filter((quest) => quest.startingCities.includes(startingCity));

  return (
    <main>
      <h1>FFXIV Completionist</h1>
      <details className="quest-preview">
        <summary>{arr.title} ({arr.quests.length})</summary>
        <p>
          <label>
            Starting city{' '}
            <select value={startingCity} onChange={(event) => setStartingCity(event.target.value)}>
              <option value="">Select a city</option>
              {arr.startingCities.map((city) => <option key={city}>{city}</option>)}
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
    </main>
  );
}
