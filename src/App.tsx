import quest from './data/quest-preview.json';

export function App() {
  return (
    <main>
      <h1>FFXIV Completionist</h1>
      <article className="quest-preview">
        <h2>{quest.name}</h2>
        <p>Level {quest.level}</p>
      </article>
    </main>
  );
}
