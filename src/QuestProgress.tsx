import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { questCompletionPrefix, readQuestProgress, writeQuestCompletion } from './questProgressStorage';

const notesKey = 'ffxiv-completionist:2:notes';

interface ProgressState {
  completed: ReadonlySet<number>;
  notes: Record<string, string>;
  storageAvailable: boolean;
}

const QuestProgress = createContext<{
  completed: ReadonlySet<number>;
  notes: Record<string, string>;
  setComplete: (rowId: number, complete: boolean) => void;
  setNote: (rowId: number, note: string) => void;
  replaceProgress: (completed: ReadonlySet<number>, notes: Record<string, string>) => void;
} | null>(null);

function loadProgress(): ProgressState {
  if (typeof window === 'undefined') return { completed: new Set(), notes: {}, storageAvailable: true };
  try {
    const completed = readQuestProgress(window.localStorage);
    let notes = {};
    try {
      Object.assign(notes, JSON.parse(window.localStorage.getItem(notesKey) ?? '{}'));
    } catch {
      // A malformed note record should not prevent loading completions.
    }
    return { completed, notes, storageAvailable: true };
  } catch {
    return { completed: new Set(), notes: {}, storageAvailable: false };
  }
}

export function QuestProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState(loadProgress);

  useEffect(() => {
    function syncProgress(event: StorageEvent) {
      if (event.key !== null && event.key !== notesKey && !event.key.startsWith(questCompletionPrefix)) return;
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
      return { ...current, completed, storageAvailable: current.storageAvailable && storageAvailable };
    });
  }

  function setNote(rowId: number, note: string) {
    const notes = { ...progress.notes };
    if (note.trim()) notes[rowId] = note;
    else delete notes[rowId];
    let storageAvailable = progress.storageAvailable;
    try {
      window.localStorage.setItem(notesKey, JSON.stringify(notes));
    } catch {
      storageAvailable = false;
    }
    setProgress((current) => ({ ...current, notes, storageAvailable }));
  }

  function replaceProgress(completed: ReadonlySet<number>, notes: Record<string, string>) {
    const storage = window.localStorage;
    const previous = readQuestProgress(storage);
    const added = [...completed].filter((id) => !previous.has(id));
    const removed = [...previous].filter((id) => !completed.has(id));
    try {
      for (const id of removed) writeQuestCompletion(storage, id, false);
      for (const id of added) writeQuestCompletion(storage, id, true);
      storage.setItem(notesKey, JSON.stringify(notes));
    } catch (error) {
      for (const id of added) writeQuestCompletion(storage, id, false);
      for (const id of removed) writeQuestCompletion(storage, id, true);
      throw error;
    }
    setProgress({ completed, notes, storageAvailable: true });
  }

  return (
    <QuestProgress.Provider value={{ completed: progress.completed, notes: progress.notes, setComplete, setNote, replaceProgress }}>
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
