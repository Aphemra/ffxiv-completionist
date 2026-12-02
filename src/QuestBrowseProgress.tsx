import { createContext, useContext, useState, type ReactNode } from 'react';

const IncompleteOnly = createContext({ incompleteOnly: false, setIncompleteOnly: (_value: boolean) => {} });

export function QuestBrowseProgress({ children }: { children: ReactNode }) {
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  return (
    <IncompleteOnly.Provider value={{ incompleteOnly, setIncompleteOnly }}>{children}</IncompleteOnly.Provider>
  );
}

export function useIncompleteOnly() {
  return useContext(IncompleteOnly).incompleteOnly;
}

export function ShowCompletedToggle() {
  const { incompleteOnly, setIncompleteOnly } = useContext(IncompleteOnly);
  return (
    <button type="button" className="quest-filter-completion" onClick={() => setIncompleteOnly(!incompleteOnly)}>
      {incompleteOnly ? 'Show Completed' : 'Hide Completed'}
    </button>
  );
}
