import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppSidebar } from './AppSidebar';
import { loadProfile, profileKey, type CharacterProfile } from './characterProfile';
import { ProfilePage } from './ProfilePage';
import { JournalCollections } from './JournalCollections';
import { QuestBrowseProgress } from './QuestBrowseProgress';
import { QuestDetailsProvider } from './QuestDetails';
import { QuestProgressProvider } from './QuestProgress';
import { QuestSearch } from './QuestSearch';
import type { QuestBrowseTarget } from './questSearchIndex';
import { msqIndex } from './questCatalog';
import { questProfileKey, type QuestProfile } from './startingRoute';

const CollectionsPage = lazy(() => import('./collections/CollectionsPage'));
function currentPage(): 'profile' | 'collections' | 'quests' {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  return hash === '#/profile' ? 'profile' : hash === '#/collections' ? 'collections' : 'quests';
}

export function App() {
  const [profile, setProfile] = useState(loadProfile);
  const [page, setPage] = useState(currentPage);

  useEffect(() => {
    function navigate() {
      setPage(currentPage());
      window.scrollTo(0, 0);
    }
    function sync(event: StorageEvent) {
      if (event.key === profileKey || event.key === null) setProfile(loadProfile());
    }
    window.addEventListener('hashchange', navigate);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('hashchange', navigate);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function saveProfile(next: CharacterProfile, updateProgress?: () => void) {
    const storage = window.localStorage;
    const previous = storage.getItem(profileKey);
    storage.setItem(profileKey, JSON.stringify(next));
    try {
      updateProgress?.();
    } catch (error) {
      if (previous === null) storage.removeItem(profileKey);
      else storage.setItem(profileKey, previous);
      throw error;
    }
    setProfile(next);
  }

  return (
    <QuestProgressProvider>
      <AppSidebar profile={profile} page={page} />
      <div className="app-content">
        {page === 'collections' ? <Suspense fallback={<main className="journal-shell" role="status">Loading collections…</main>}><CollectionsPage /></Suspense>
          : page === 'profile' ? <ProfilePage profile={profile} onSave={saveProfile} />
          : profile.startingCity ? <QuestJournal key={questProfileKey(profile)} profile={profile} />
            : <main className="journal-shell">
              <header className="journal-heading">
                <p className="journal-eyebrow">Progression</p>
                <h1>Quest Journal</h1>
              </header>
              <section className="journal-setup">
                <h2>Configure your profile to use the Quest Journal</h2>
                <p>Save your starting city to unlock browsing and search for your ARR route.</p>
                <a href="#/profile">Configure Profile</a>
              </section>
            </main>}
      </div>
    </QuestProgressProvider>
  );
}

function QuestJournal({ profile }: { profile: QuestProfile }) {
  const [searchActive, setSearchActive] = useState(false);
  const [category, setCategory] = useState('msq');
  const [expansion, setExpansion] = useState('A Realm Reborn');
  const [navigation, setNavigation] = useState<{ target: QuestBrowseTarget; revision: number }>();
  const browseScroll = useRef<number | null>(null);

  const updateSearch = useCallback((active: boolean) => {
    if (active && browseScroll.current === null) browseScroll.current = window.scrollY;
    setSearchActive(active);
  }, []);

  useLayoutEffect(() => {
    if (!searchActive && browseScroll.current !== null) {
      window.scrollTo(0, browseScroll.current);
      browseScroll.current = null;
    }
  }, [searchActive]);

  function browseFromSearch(target: QuestBrowseTarget) {
    browseScroll.current = 0;
    setCategory(target.category);
    if (target.category === 'msq') {
      setExpansion(msqIndex.collectionsById.get(target.collectionId)?.expansion ?? 'A Realm Reborn');
    } else {
      setExpansion('');
    }
    setNavigation((previous) => ({ target, revision: (previous?.revision ?? 0) + 1 }));
  }

  return (
    <QuestDetailsProvider>
        <main className="journal-shell" data-search-active={searchActive}>
          <QuestBrowseProgress>
            <QuestSearch profile={profile} onActiveChange={updateSearch} onBrowse={browseFromSearch}
              category={category} expansion={expansion} onCategory={setCategory} onExpansion={setExpansion} />
            <div hidden={searchActive}>
              <JournalCollections key={navigation?.revision ?? 0} initialSelection={navigation?.target}
                category={category} expansion={expansion} profile={profile} />
            </div>
          </QuestBrowseProgress>
        </main>
    </QuestDetailsProvider>
  );
}
