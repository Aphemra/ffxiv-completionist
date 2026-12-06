import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import catalogUrl from '../data/collections/catalog.json?url';
import { GameImage } from '../images/GameImage';
import { UnlockConditions } from './UnlockConditions';
import { categories, entryKey, normalizeSearch, searchableCollectionText, sourceSummary, type Category, type CollectionCatalog, type CollectionEntry } from './model';
import { isCollectionChange, readCollected, writeCollected } from './storage';
import './collections.css';

const sections = Object.entries(categories) as [Category, string][];
const pageSize = 24;
const names = new Intl.Collator('en', { numeric: true });
let pendingCatalog: Promise<CollectionCatalog> | undefined;

function loadCatalog() {
  pendingCatalog ??= fetch(catalogUrl).then(async response => {
    if (!response.ok) throw new Error('Collection catalog unavailable.');
    return await response.json() as CollectionCatalog;
  }).catch(error => {
    pendingCatalog = undefined;
    throw error;
  });
  return pendingCatalog;
}

function Art({ entry, version }: { entry: CollectionEntry; version: string }) {
  return <GameImage asset={{ version, path: entry.image }} fallback={entry.name} />;
}

function loadProgress() {
  try { return { owned: readCollected(window.localStorage), error: '' }; }
  catch { return { owned: new Set<string>(), error: 'Browser storage is unavailable. Collection progress could not be read.' }; }
}

function EntryDetails({ entry, version, owned, onToggle, onClose, error }: {
  entry: CollectionEntry; version: string; owned: boolean; onToggle: () => void; onClose: () => void; error: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  function close() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose();
    else setClosing(true);
  }
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(onClose, 160);
    return () => window.clearTimeout(timer);
  }, [closing, onClose]);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { node.close(); document.body.style.overflow = previous; };
  }, []);
  return <dialog ref={dialog} className="collection-detail" aria-labelledby="collectible-title"
    data-closing={closing} onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <article>
      <div className="collection-detail-top"><span className="journal-eyebrow">{categories[entry.category]}</span>
        <button type="button" className="collection-close" aria-label="Close details" onClick={close}>×</button></div>
      <div className="collection-detail-title"><Art version={version} entry={entry} /><div>
        <h2 id="collectible-title">{entry.name}</h2>{entry.group && <small>{entry.group}</small>}
      </div></div>
      <UnlockConditions entry={entry} />
      {entry.detail && (entry.category !== 'music' || !!entry.acquisition?.routes.length) && <p>{entry.detail}</p>}
      {entry.lore && <p className="collection-lore">{entry.lore}</p>}
      <button type="button" className="collection-own" aria-pressed={owned} onClick={onToggle}>
        {owned ? '✓ Collected' : 'Mark as collected'}</button>
      {error && <p role="alert">{error}</p>}
    </article>
  </dialog>;
}

export default function CollectionsPage() {
  const [catalog, setCatalog] = useState<CollectionCatalog>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void loadCatalog().then(data => { if (active) setCatalog(data); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  if (catalog) return <CollectionBrowser catalog={catalog} />;
  return <main className="journal-shell"><h1>Collections</h1>
    {failed ? <div role="alert"><p>Could not load the collection catalog.</p>
      <button className="quest-filter-clear" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</button>
    </div> : <p role="status">Loading collections…</p>}
  </main>;
}

function CollectionBrowser({ catalog }: { catalog: CollectionCatalog }) {
  const version = catalog.source.version;
  const entries = useMemo(() => catalog.entries.toSorted((a, b) => names.compare(a.name, b.name) || a.rowId - b.rowId), [catalog]);
  const shelves = useMemo(() => new Map(sections.map(([id]) => [id, catalog.entries.filter(e => e.category === id)])), [catalog]);
  const searchText = useMemo(() => entries.map(searchableCollectionText), [entries]);
  const [progress, setProgress] = useState(loadProgress);
  const [category, setCategory] = useState<Category>('mounts');
  const [allCategories, setAllCategories] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<CollectionEntry>();
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (isCollectionChange(event.key)) setProgress(loadProgress()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function toggle(entry: CollectionEntry) {
    const id = entryKey(entry);
    const value = !progress.owned.has(id);
    try {
      writeCollected(window.localStorage, id, value);
      setProgress(current => {
        const owned = new Set(current.owned);
        if (value) owned.add(id); else owned.delete(id);
        return { owned, error: '' };
      });
    } catch { setProgress(current => ({ ...current, error: 'Could not save your collection progress in this browser.' })); }
  }
  const counts = useMemo(() => new Map(sections.map(([id]) => [id,
    shelves.get(id)!.filter(entry => progress.owned.has(entryKey(entry))).length])), [progress.owned, shelves]);
  const matches = useMemo(() => {
    const term = normalizeSearch(query);
    return entries.filter((entry, index) => (allCategories || category === entry.category)
      && (status === 'all' || progress.owned.has(entryKey(entry)) === (status === 'owned'))
      && (!term || searchText[index].includes(term)));
  }, [query, category, allCategories, status, progress.owned, entries, searchText]);
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const start = (currentPage - 1) * pageSize;
  const title = allCategories ? 'All collections' : categories[category];
  const grid = useRef<HTMLUListElement>(null);
  const slide = useRef(0);
  useLayoutEffect(() => {
    const direction = slide.current;
    slide.current = 0;
    if (!direction || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    grid.current?.animate([
      { transform: `translateX(${direction * 100}%)`, opacity: 0.3 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: 320, easing: 'cubic-bezier(.22,.8,.25,1)' });
  }, [currentPage]);

  function changePage(next: number) {
    slide.current = Math.sign(next - currentPage);
    setPage(next);
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: 'start' });
  }

  return <main className="journal-shell collection-shell">
    <header className="journal-heading">
      <p className="journal-eyebrow">Collection log</p><h1>Collections</h1>
      <p className="journal-intro">Browse your collection and mark what you’ve unlocked.</p>
      <p className="journal-total"><strong>{[...counts.values()].reduce((a, b) => a + b, 0).toLocaleString()}</strong> / {entries.length.toLocaleString()} collected</p>
    </header>
    <div className="collection-shelves" role="group" aria-label="Collection categories">
      {sections.map(([id, name]) => {
        const shelf = shelves.get(id)!;
        const done = counts.get(id)!;
        return <button type="button" key={id} aria-pressed={!allCategories && category === id} className="collection-shelf"
          onClick={() => { setCategory(id); setAllCategories(false); setPage(1); }}>
          <Art version={version} entry={shelf[0]} /><span><strong>{name}</strong><small>{done} / {shelf.length}</small>
          <progress aria-label={`${name} collected`} value={done} max={shelf.length} /></span>
        </button>;
      })}
    </div>
    <section className="collection-toolbar" aria-label="Collection filters">
      <label className="quest-search-label">Search
        <input type="search" value={query} placeholder="Name, item, duty, vendor, currency..."
          onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
      <label className="quest-search-label">Status
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="all">Any status</option><option value="missing">Uncollected</option><option value="owned">Collected</option>
        </select></label>
      <button type="button" className="quest-filter-scope" aria-pressed={allCategories}
        onClick={() => { setAllCategories(!allCategories); setPage(1); }}>All collections</button>
    </section>
    {progress.error && <p role="alert" className="profile-error">{progress.error}</p>}
    <section aria-labelledby="collection-results-title">
      <div className="collection-results-heading">
        <h2 id="collection-results-title" ref={resultsHeading} tabIndex={-1}>{title}</h2>
        <span role="status">{matches.length ? `${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length.toLocaleString()}` : '0 matches'}</span>
      </div>
      {matches.length ? <div className="collection-viewport"><ul ref={grid} className="collection-grid" key={`${title}-${currentPage}`}>
        {matches.slice(start, start + pageSize).map(entry => {
          const key = entryKey(entry);
          const owned = progress.owned.has(key);
          return <li key={key} className="collection-card" data-owned={owned}>
            <button type="button" className="collection-open" onClick={() => setSelected(entry)} aria-label={`Details for ${entry.name}, ${sourceSummary(entry)}`}>
              <Art version={version} entry={entry} /><strong title={entry.name}>{entry.name}</strong>
              <small>{entry.group || categories[entry.category]}</small>
              <span className="collection-method">{sourceSummary(entry)}</span>
            </button>
            <button type="button" className="collection-check" aria-label={`Collected: ${entry.name}`} aria-pressed={owned}
              title={owned ? 'Mark as uncollected' : 'Mark as collected'} onClick={() => toggle(entry)}>
              {owned ? '✓' : (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                  <path d="M2 8h12M8 2v12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </li>;
        })}
      </ul></div> : <div className="collection-empty"><h3>No matching collectibles</h3>
        <button type="button" className="quest-filter-clear" onClick={() => { setStatus('all'); setQuery(''); setPage(1); }}>Clear filters</button></div>}
      {lastPage > 1 && <nav className="collection-pages" aria-label="Collection pages">
        <button type="button" className="quest-filter-clear" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>Previous</button>
        <span>Page {currentPage} of {lastPage}</span>
        <button type="button" className="quest-filter-clear" disabled={currentPage === lastPage} onClick={() => changePage(currentPage + 1)}>Next</button>
      </nav>}
    </section>
    {selected && <EntryDetails version={version} entry={selected} owned={progress.owned.has(entryKey(selected))} onClose={() => setSelected(undefined)}
      onToggle={() => toggle(selected)} error={progress.error} />}
  </main>;
}
