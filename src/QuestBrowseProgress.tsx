import { createContext, useContext, useState, type ReactNode } from 'react';

const preferenceKey = 'ffxiv-completionist:2:journal:hide-completed';
const IncompleteOnly = createContext({ incompleteOnly: false, setIncompleteOnly: (_value: boolean) => {} });

function readPreference() {
  try {
    return window.localStorage.getItem(preferenceKey) === 'true';
  } catch {
    return false;
  }
}

export function QuestBrowseProgress({ children }: { children: ReactNode }) {
  const [incompleteOnly, updatePreference] = useState(readPreference);
  function setIncompleteOnly(value: boolean) {
    updatePreference(value);
    try {
      window.localStorage.setItem(preferenceKey, String(value));
    } catch {
      // Keep the toggle usable when browser storage is unavailable.
    }
  }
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
