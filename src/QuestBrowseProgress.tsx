import { createContext, useContext, useState, type ReactNode } from 'react';
import { useQuestProgress } from './QuestProgress';
import type { QuestListRow } from './questIndex';

const IncompleteOnly = createContext(false);

export function QuestBrowseProgress({ children }: { children: ReactNode }) {
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  return (
    <IncompleteOnly.Provider value={incompleteOnly}>
      <section aria-label="Quest collections">
        <label className="quest-browse-toggle">
          <input type="checkbox" checked={incompleteOnly} onChange={(event) => setIncompleteOnly(event.currentTarget.checked)} />
          {' '}Incomplete only
        </label>
        {children}
      </section>
    </IncompleteOnly.Provider>
  );
}

export function useIncompleteOnly() {
  return useContext(IncompleteOnly);
}

export function useCollectionProgress() {
  const { completed } = useQuestProgress();

  function label(quests: readonly Pick<QuestListRow, 'rowId'>[]) {
    return `${quests.filter(({ rowId }) => completed.has(rowId)).length}/${quests.length} complete`;
  }

  function questlineLabel(rowIds: readonly number[]) {
    return `${rowIds.filter((rowId) => completed.has(rowId)).length}/${rowIds.length} complete`;
  }

  return { label, questlineLabel };
}
