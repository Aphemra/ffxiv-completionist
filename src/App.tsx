import { useState } from 'react';
import arr from './data/arr-2.0-msq.json';
import bard from './data/bard-job-quests.json';
import quest from './data/quest-preview.json';
import { MsqCollections } from './MsqCollections';

export function App() {
  const [startingCity, setStartingCity] = useState('');
  const arrQuests = arr.quests.filter((quest) => quest.startingCities.includes(startingCity));

  return (
    <main>
      <h1>FFXIV Completionist</h1>
      <article className="quest-preview">
        <h2>{quest.name}</h2>
        <p>Level {quest.level}</p>
      </article>
      <details className="quest-preview">
        <summary>{bard.title} ({bard.quests.length})</summary>
        <ol>
          {bard.quests.map(({ rowId, name, level }) => (
            <li key={rowId}>{name} · Level {level}</li>
          ))}
        </ol>
      </details>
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
        {startingCity && (
          <ol>
            {arrQuests.map(({ rowId, name, level }) => (
              <li key={rowId}>{name} · Level {level}</li>
            ))}
          </ol>
        )}
      </details>
      <MsqCollections />
    </main>
  );
}
