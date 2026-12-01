import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { loadQuestIndex } from './questCatalog';
import { QuestList } from './QuestList';
import { useQuestDetails } from './QuestDetails';
import { useQuestProgress } from './QuestProgress';
import { buildQuestSearch, normalizeQuestSearch, questFilterFields, type QuestFilters } from './questSearchIndex';

const fields = Object.keys(questFilterFields) as (keyof QuestFilters)[];
const specialLabels: Record<string, string> = {
  msq: 'Main scenario', side: 'Side quests', 'side-stories': 'Side stories',
  societies: 'Allied societies', 'aether-current': 'Aether Current',
};

function optionLabel(value: string) {
  return specialLabels[value] ?? value.replace(/^[a-z]|-[a-z]/g, (match) => match.replace('-', ' ').toUpperCase());
}

const pageSize = 25;
let pendingSearch: Promise<ReturnType<typeof buildQuestSearch>> | undefined;

function loadSearch() {
  pendingSearch ??= loadQuestIndex().then(buildQuestSearch).catch((error) => {
    pendingSearch = undefined;
    throw error;
  });
  return pendingSearch;
}

export function QuestSearch({ onActiveChange }: { onActiveChange: (active: boolean) => void }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<QuestFilters>({});
  const [filtersOpened, setFiltersOpened] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [index, setIndex] = useState<Awaited<ReturnType<typeof loadSearch>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const { completed } = useQuestProgress();
  const { index: details, failed: detailsFailed } = useQuestDetails();
  const activeFields = fields.filter((field) => filters[field]);
  const hasCriteria = Boolean(normalizeQuestSearch(query)) || activeFields.length > 0;
  const needsIndex = hasCriteria || filtersOpened;

  useEffect(() => { onActiveChange(hasCriteria); }, [hasCriteria, onActiveChange]);

  useEffect(() => {
    if (!needsIndex || index) return;
    let active = true;
    loadSearch().then(
      (loaded) => { if (active) setIndex(loaded); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [needsIndex, index, attempt]);

  const options = useMemo(() => index?.options(details, filters), [index, details, filters]);
  const results = useMemo(() => index?.search(deferredQuery, filters, completed, details) ?? [],
    [index, deferredQuery, filters, completed, details]);

  function setFilter(field: keyof QuestFilters, value: string) {
    setFilters((current) => ({
      ...current, [field]: value,
      ...(field === 'region' ? { zone: '' } : {}),
      ...(field === 'expansion' ? { patch: '' } : {}),
    }));
    setLimit(pageSize);
  }

  return (
    <section className="quest-preview" aria-label="Global quest search">
      <label className="quest-search-label">
        Search quests
        <input type="search" value={query} onChange={(event) => {
          setQuery(event.currentTarget.value);
          setLimit(pageSize);
        }} />
      </label>
      <details onToggle={(event) => {
        if (event.currentTarget.open) setFiltersOpened(true);
      }}>
        <summary>Filters</summary>
        {filtersOpened && !details && (
          <p role="status">{detailsFailed
            ? 'Expansion, starting zone, and unlock filters are unavailable.'
            : 'Loading expansion, starting zone, and unlock filters.'}</p>
        )}
        <div className="quest-search-filters">
          {fields.map((field) => (
            <label key={field}>
              {questFilterFields[field]}
              <select value={filters[field] ?? ''} onChange={(event) => setFilter(field, event.currentTarget.value)}
                disabled={!options?.[field].length || (!details && field !== 'completion' && field !== 'category')}>
                <option value="">{field === 'patch' && !filters.expansion ? 'Choose an expansion'
                  : field === 'zone' && !filters.region ? 'Choose a region' : 'Any'}</option>
                {options?.[field].map((value) => <option key={value} value={value}>{optionLabel(value)}</option>)}
              </select>
            </label>
          ))}
        </div>
        {filters.expansion && <p>Patch filtering covers main scenario quests with a known patch.</p>}
      </details>
      {activeFields.length > 0 && (
        <div className="quest-search-chips" aria-label="Active filters">
          {activeFields.map((field) => {
            const label = `${questFilterFields[field]}: ${optionLabel(filters[field]!)}`;
            return <button key={field} type="button" aria-label={`Remove filter ${label}`}
              onClick={() => setFilter(field, '')}>{label} <span aria-hidden="true">×</span></button>;
          })}
        </div>
      )}
      {needsIndex && (hasCriteria || !index) && (
        <p role="status">
          {failed ? 'Quest search could not load.'
            : !index ? 'Loading quest search.'
            : deferredQuery !== query ? 'Updating results.'
            : `${results.length} ${results.length === 1 ? 'quest' : 'quests'} found.`}
        </p>
      )}
      {needsIndex && failed && (
        <button type="button" onClick={() => {
          setFailed(false);
          setAttempt((current) => current + 1);
        }}>Retry search</button>
      )}
      {hasCriteria && index && results.length > 0 && (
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
