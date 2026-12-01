import { useState } from 'react';
import arr from './data/msq/2.0.json';
import { JobRoleCollections } from './JobRoleCollections';
import { MsqCollections } from './MsqCollections';

export function App() {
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
        {startingCity && (
          <ol>
            {arrQuests.map(({ rowId, name, level }) => (
              <li key={rowId}>{name} · Level {level}</li>
            ))}
          </ol>
        )}
      </details>
      <MsqCollections />
      <JobRoleCollections />
    </main>
  );
}
