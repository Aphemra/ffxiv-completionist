import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { loadQuestIndex } from './questCatalog';
import { QuestList } from './QuestList';
import { buildQuestSearch, normalizeQuestSearch } from './questSearchIndex';

const pageSize = 25;
let pendingSearch: Promise<ReturnType<typeof buildQuestSearch>> | undefined;

function loadSearch() {
  pendingSearch ??= loadQuestIndex().then(buildQuestSearch).catch((error) => {
    pendingSearch = undefined;
    throw error;
  });
  return pendingSearch;
}

export function QuestSearch() {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [index, setIndex] = useState<Awaited<ReturnType<typeof loadSearch>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const hasQuery = Boolean(normalizeQuestSearch(query));

  useEffect(() => {
    if (!hasQuery || index) return;
    let active = true;
    loadSearch().then(
      (loaded) => { if (active) setIndex(loaded); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [hasQuery, index, attempt]);

  const results = useMemo(() => index?.search(deferredQuery) ?? [], [index, deferredQuery]);

  return (
    <section className="quest-preview" aria-label="Global quest search">
      <label className="quest-search-label">
        Search quests
        <input type="search" value={query} onChange={(event) => {
          setQuery(event.currentTarget.value);
          setLimit(pageSize);
        }} />
      </label>
      {hasQuery && (
        <p role="status">
          {failed ? 'Quest search could not load.'
            : !index ? 'Loading quest search.'
            : deferredQuery !== query ? 'Updating results.'
            : `${results.length} ${results.length === 1 ? 'quest' : 'quests'} found.`}
        </p>
      )}
      {hasQuery && failed && (
        <button type="button" onClick={() => {
          setFailed(false);
          setAttempt((current) => current + 1);
        }}>Retry search</button>
      )}
      {hasQuery && index && results.length > 0 && (
        <>
          <QuestList quests={results.slice(0, limit)} contextByRowId={index.labels} />
          {limit < results.length && (
            <button type="button" className="quest-search-more" onClick={() => setLimit(limit + pageSize)}>
              Show {Math.min(pageSize, results.length - limit)} more
            </button>
          )}
        </>
      )}
    </section>
  );
}
