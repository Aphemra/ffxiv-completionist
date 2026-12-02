import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { JournalCollections } from './JournalCollections';
import { QuestBrowseProgress } from './QuestBrowseProgress';
import { QuestDetailsProvider } from './QuestDetails';
import { QuestProgressProvider } from './QuestProgress';
import { QuestSearch } from './QuestSearch';
import type { QuestBrowseTarget } from './questSearchIndex';
import { msqIndex } from './questCatalog';

export function App() {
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
    <QuestProgressProvider>
      <QuestDetailsProvider>
        <main className="journal-shell" data-search-active={searchActive}>
          <QuestBrowseProgress>
            <QuestSearch onActiveChange={updateSearch} onBrowse={browseFromSearch}
              category={category} expansion={expansion} onCategory={setCategory} onExpansion={setExpansion} />
            <div hidden={searchActive}>
              <JournalCollections key={navigation?.revision ?? 0} initialSelection={navigation?.target}
                category={category} expansion={expansion} />
            </div>
          </QuestBrowseProgress>
        </main>
      </QuestDetailsProvider>
    </QuestProgressProvider>
  );
}
