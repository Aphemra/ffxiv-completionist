import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { loadQuestIndex } from './questCatalog';
import { QuestList } from './QuestList';
import { useQuestDetails } from './QuestDetails';
import { useQuestProgress } from './QuestProgress';
import { ShowCompletedToggle, useIncompleteOnly } from './QuestBrowseProgress';
import { patchTitle } from './patchTitles';
import { buildQuestSearch, expansionOrder, journalCategories, normalizeQuestSearch, questFilterFields, type QuestFilters } from './questSearchIndex';
import type { QuestBrowseTarget } from './questSearchIndex';
import type { StartingCity } from './characterProfile';

const specialLabels: Record<string, string> = {
  msq: 'Main scenario', side: 'Side quests', 'side-stories': 'Side stories',
  societies: 'Allied societies', 'aether-current': 'Aether Current',
};

function optionLabel(value: string) {
  return specialLabels[value] ?? value.replace(/^[a-z]|-[a-z]/g, (match) => match.replace('-', ' ').toUpperCase());
}

const pageSize = 25;
const searchesByCity = new Map<StartingCity, Promise<ReturnType<typeof buildQuestSearch>>>();

function loadSearch(city: StartingCity) {
  const existing = searchesByCity.get(city);
  if (existing) return existing;
  const pending = loadQuestIndex(city).then(buildQuestSearch).catch((error) => {
    searchesByCity.delete(city);
    throw error;
  });
  searchesByCity.set(city, pending);
  return pending;
}

export function QuestSearch({ onActiveChange, onBrowse, category, expansion, onCategory, onExpansion, city }: {
  city: StartingCity;
  onActiveChange: (active: boolean) => void;
  onBrowse: (target: QuestBrowseTarget) => void;
  category: string;
  expansion: string;
  onCategory: (category: string) => void;
  onExpansion: (expansion: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<QuestFilters>({});
  const [searchFilteredSelection, setSearchFilteredSelection] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const hideCompleted = useIncompleteOnly();
  const [limit, setLimit] = useState(pageSize);
  const [index, setIndex] = useState<Awaited<ReturnType<typeof loadSearch>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const { completed } = useQuestProgress();
  const { index: details, failed: detailsFailed } = useQuestDetails();
  const hasFilters = Object.values(filters).some(Boolean);
  const hasCriteria = Boolean(normalizeQuestSearch(query)) || hasFilters || (category !== 'msq' && Boolean(expansion));

  useEffect(() => { onActiveChange(hasCriteria); }, [hasCriteria, onActiveChange]);

  useEffect(() => {
    if (index) return;
    let active = true;
    loadSearch(city).then(
      (loaded) => {
        if (active) {
          setIndex(loaded);
          setFailed(false);
        }
      },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [index, attempt, city]);

  const options = useMemo(() => index?.options(details, { ...filters, expansion }), [index, details, filters, expansion]);
  const results = useMemo(() => {
    if (!hasCriteria || !index) return [];
    return index.search(deferredQuery, {
      ...filters,
      ...(searchFilteredSelection ? { category } : {}),
      expansion,
    }, completed, details, hideCompleted);
  }, [index, deferredQuery, filters, completed, details, hasCriteria, searchFilteredSelection, category, expansion, hideCompleted]);

  function setFilter(field: keyof QuestFilters, value: string) {
    setFilters((current) => ({
      ...current, [field]: value,
      ...(field === 'region' ? { zone: '' } : {}),
    }));
    setLimit(pageSize);
  }

  function clearSearch() {
    setQuery('');
    if (category !== 'msq') onExpansion('');
    setFilters({});
    setLimit(pageSize);
  }

  function renderFilter(field: 'patch' | 'unlock' | 'region' | 'zone') {
    return (
      <label>
        {questFilterFields[field]}
        <select value={filters[field] ?? ''} onChange={(event) => setFilter(field, event.currentTarget.value)}
          disabled={!options?.[field].length || (!details && field !== 'patch')}>
          <option value="">{field === 'patch' && !expansion ? 'Choose an expansion'
            : field === 'zone' && !filters.region ? 'Choose a region' : 'Any'}</option>
          {options?.[field].map((value) => (
            <option key={value} value={value}>{field === 'patch' ? patchTitle(value) : optionLabel(value)}</option>
          ))}
        </select>
      </label>
    );
  }

  const counts = useMemo(() => index?.completionCounts(completed), [index, completed]);

  return (
    <>
      <header className="journal-heading">
        <p className="journal-eyebrow">Progression</p>
        <h1>Quest Journal</h1>
        <p className="journal-intro">Track quests across the main scenario, jobs, and side stories.</p>
        {counts && (
          <p className="journal-total">{counts.done.toLocaleString()} / {counts.total.toLocaleString()} quests complete</p>
        )}
      </header>
      <section className="journal-search" aria-label="Global quest search">
        <div className="journal-search-top">
          <label className="quest-search-label">
            Search quests
            <input type="search" placeholder="Search by quest name" value={query} onChange={(event) => {
              setQuery(event.currentTarget.value);
              setLimit(pageSize);
            }} />
          </label>
          <div className="quest-filter-actions">
            <ShowCompletedToggle />
            <button type="button" className="quest-filter-scope" aria-pressed={searchFilteredSelection}
              onClick={() => {
                setSearchFilteredSelection((current) => !current);
                setLimit(pageSize);
              }}>Filtered Search</button>
            <button type="button" className="quest-filter-clear"
              disabled={!hasFilters && !expansion}
              onClick={() => {
                setFilters({});
                onExpansion('');
                setLimit(pageSize);
              }}>Clear Filters</button>
          </div>
        </div>
        <button type="button" className="journal-filter-toggle" aria-expanded={filtersOpen}
          aria-controls={filtersId} onClick={() => setFiltersOpen((current) => !current)}>
          <span className="journal-filter-label">Filters</span>
          <svg className="journal-filter-chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path d="m6 4 4 4-4 4" />
          </svg>
        </button>
        <div className="journal-disclosure" id={filtersId} data-open={filtersOpen} inert={!filtersOpen}>
          <div className="journal-disclosure-clip">
            <div className="quest-filter-panel">
              {detailsFailed && <p role="status">Starting zone and unlock filters are unavailable.</p>}
              <div className="quest-search-filters">
                <label>Category
                  <select value={category} onChange={(event) => {
                    onCategory(event.currentTarget.value);
                    onExpansion(event.currentTarget.value === 'msq' ? 'A Realm Reborn' : '');
                    setFilters((current) => ({ ...current, patch: '' }));
                    setLimit(pageSize);
                  }}>
                    {journalCategories.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>
                <label>Expansion
                  <select value={expansion} onChange={(event) => {
                    onExpansion(event.currentTarget.value);
                    setFilters((current) => ({ ...current, patch: '' }));
                    setLimit(pageSize);
                  }}>
                    <option value="">All expansions</option>
                    {expansionOrder.map((name) => <option key={name}>{name}</option>)}
                  </select>
                </label>
                {renderFilter('patch')}
                {renderFilter('unlock')}
                {renderFilter('region')}
                {renderFilter('zone')}
              </div>
              {filters.patch && <p>Patch filtering covers main scenario quests with a known patch.</p>}
            </div>
          </div>
        </div>
      </section>
      {(hasCriteria || !index) && (
        <section className="journal-results" aria-label="Quest search results">
          {hasCriteria && <h2 className="journal-results-heading">Search results</h2>}
          <p role="status">
            {failed ? 'Quest search could not load.'
              : !index ? 'Loading quest search.'
              : deferredQuery !== query ? 'Updating results.'
              : `${results.length} ${results.length === 1 ? 'quest' : 'quests'} found.`}
          </p>
          {hasCriteria && (
            <button type="button" className="quest-search-more" onClick={clearSearch}>Back to collection</button>
          )}
          {failed && (
            <button type="button" onClick={() => {
              setFailed(false);
              setAttempt((current) => current + 1);
            }}>Retry search</button>
          )}
          {hasCriteria && index && results.length > 0 && (
            <>
              <QuestList quests={results.slice(0, limit)} contextByRowId={index.labels}
                browseLinksByRowId={index.browseLinks} onBrowse={(target) => {
                  clearSearch();
                  onBrowse(target);
                }} />
              {limit < results.length && (
                <button type="button" className="quest-search-more" onClick={() => setLimit(limit + pageSize)}>
                  Show {Math.min(pageSize, results.length - limit)} more
                </button>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
