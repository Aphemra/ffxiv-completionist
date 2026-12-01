import quest from './data/quest-preview.json';
import bard from './data/bard-job-quests.json';

export function App() {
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
    </main>
  );
}
