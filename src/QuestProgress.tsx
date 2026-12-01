import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { questCompletionPrefix, readQuestProgress, writeQuestCompletion } from './questProgressStorage';

interface ProgressState {
  completed: ReadonlySet<number>;
  storageAvailable: boolean;
}

const QuestProgress = createContext<{
  completed: ReadonlySet<number>;
  setComplete: (rowId: number, complete: boolean) => void;
} | null>(null);

function loadProgress(): ProgressState {
  if (typeof window === 'undefined') return { completed: new Set(), storageAvailable: true };
  try {
    return { completed: readQuestProgress(window.localStorage), storageAvailable: true };
  } catch {
    return { completed: new Set(), storageAvailable: false };
  }
}

export function QuestProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState(loadProgress);

  useEffect(() => {
    function syncProgress(event: StorageEvent) {
      if (event.key !== null && !event.key.startsWith(questCompletionPrefix)) return;
      setProgress((current) => current.storageAvailable ? loadProgress() : current);
    }
    window.addEventListener('storage', syncProgress);
    return () => window.removeEventListener('storage', syncProgress);
  }, []);

  function setComplete(rowId: number, complete: boolean) {
    let storageAvailable = true;
    try {
      writeQuestCompletion(window.localStorage, rowId, complete);
    } catch {
      storageAvailable = false;
    }
    setProgress((current) => {
      const completed = new Set(current.completed);
      if (complete) completed.add(rowId);
      else completed.delete(rowId);
      return { completed, storageAvailable: current.storageAvailable && storageAvailable };
    });
  }

  return (
    <QuestProgress.Provider value={{ completed: progress.completed, setComplete }}>
      {!progress.storageAvailable && <p role="status">Browser storage is unavailable. Progress may be lost on reload.</p>}
      {children}
    </QuestProgress.Provider>
  );
}

export function useQuestProgress() {
  const progress = useContext(QuestProgress);
  if (!progress) throw new Error('Quest lists require a quest progress provider.');
  return progress;
}
