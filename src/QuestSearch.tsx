import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { loadQuestIndex } from './questCatalog';
import { QuestList } from './QuestList';
import { useQuestDetails } from './QuestDetails';
import { useQuestProgress } from './QuestProgress';
import { ShowCompletedToggle, useIncompleteOnly } from './QuestBrowseProgress';
import { patchTitle } from './patchTitles';
import { buildQuestSearch, expansionOrder, journalCategories, normalizeQuestSearch, questFilterFields, type QuestFilters } from './questSearchIndex';
import type { QuestBrowseTarget, QuestSearchGroupId } from './questSearchIndex';
import { questProfileKey, type QuestProfile } from './startingRoute';

const specialLabels: Record<string, string> = {
  msq: 'Main scenario', side: 'Side quests', 'side-stories': 'Side stories',
  societies: 'Allied societies', 'aether-current': 'Aether Current',
};

function optionLabel(value: string) {
  return specialLabels[value] ?? value.replace(/^[a-z]|-[a-z]/g, (match) => match.replace('-', ' ').toUpperCase());
}

const pageSize = 25;
const searchesByProfile = new Map<string, Promise<ReturnType<typeof buildQuestSearch>>>();

function loadSearch(profile: QuestProfile) {
  const key = questProfileKey(profile);
  const existing = searchesByProfile.get(key);
  if (existing) return existing;
  const pending = loadQuestIndex(profile).then(buildQuestSearch).catch((error) => {
    searchesByProfile.delete(key);
    throw error;
  });
  searchesByProfile.set(key, pending);
  return pending;
}

export function QuestSearch({ onActiveChange, onBrowse, category, expansion, onCategory, onExpansion, profile }: {
  profile: QuestProfile;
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
  const [limits, setLimits] = useState<Partial<Record<QuestSearchGroupId, number>>>({});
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
    loadSearch(profile).then(
      (loaded) => {
        if (active) {
          setIndex(loaded);
          setFailed(false);
        }
      },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [index, attempt, profile]);

  const options = useMemo(() => index?.options(details, { ...filters, expansion }), [index, details, filters, expansion]);
  const results = useMemo(() => {
    if (!hasCriteria || !index) return [];
    return index.searchGrouped(deferredQuery, {
      ...filters,
      ...(searchFilteredSelection ? { category } : {}),
      expansion,
    }, completed, details, hideCompleted);
  }, [index, deferredQuery, filters, completed, details, hasCriteria, searchFilteredSelection, category, expansion, hideCompleted]);

  const resultCount = new Set(results.flatMap(({ quests }) => quests.map(({ rowId }) => rowId))).size;

  function setFilter(field: keyof QuestFilters, value: string) {
    setFilters((current) => ({
      ...current, [field]: value,
      ...(field === 'region' ? { zone: '' } : {}),
    }));
    setLimits({});
  }

  function clearSearch() {
    setQuery('');
    if (category !== 'msq') onExpansion('');
    setFilters({});
    setLimits({});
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
            <input type="search" placeholder="Quest, NPC, zone, item, unlock, or duty" value={query} onChange={(event) => {
              setQuery(event.currentTarget.value);
              setLimits({});
            }} />
          </label>
          <div className="quest-filter-actions">
            <ShowCompletedToggle />
            <button type="button" className="quest-filter-scope" aria-pressed={searchFilteredSelection}
              onClick={() => {
                setSearchFilteredSelection((current) => !current);
                setLimits({});
              }}>Filtered Search</button>
            <button type="button" className="quest-filter-clear"
              disabled={!hasFilters && !expansion}
              onClick={() => {
                setFilters({});
                onExpansion('');
                setLimits({});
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
                    setLimits({});
                  }}>
                    {journalCategories.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>
                <label>Expansion
                  <select value={expansion} onChange={(event) => {
                    onExpansion(event.currentTarget.value);
                    setFilters((current) => ({ ...current, patch: '' }));
                    setLimits({});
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
              : !details && !detailsFailed ? 'Loading search details.'
              : resultCount === 0 ? 'No quests found.'
              : `${resultCount} ${resultCount === 1 ? 'quest' : 'quests'} found.`}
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
          {hasCriteria && detailsFailed && <p>Search details are unavailable. Some matches may be missing.</p>}
          {hasCriteria && index && results.map(({ id, title, quests, matches }) => {
            const limit = limits[id] ?? pageSize;
            return (
              <div className="quest-search-group" key={id}>
                {title && <h3>{title} <span>({quests.length.toLocaleString()})</span></h3>}
                <QuestList quests={quests.slice(0, limit)} contextByRowId={index.labels}
                  matchesByRowId={matches} browseLinksByRowId={index.browseLinks} onBrowse={(target) => {
                    clearSearch();
                    onBrowse(target);
                  }} />
                {limit < quests.length && (
                  <button type="button" className="quest-search-more"
                    onClick={() => setLimits((current) => ({ ...current, [id]: limit + pageSize }))}>
                    Show {Math.min(pageSize, quests.length - limit)} more{title ? ` in ${title.toLowerCase()}` : ''}
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
