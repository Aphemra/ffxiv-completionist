export const questCompletionPrefix = 'ffxiv-completionist:2:quest:';

interface QuestStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function readQuestProgress(storage: QuestStorage): ReadonlySet<number> {
  const completed = new Set<number>();
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(questCompletionPrefix) || storage.getItem(key) !== '1') continue;
    const id = key.slice(questCompletionPrefix.length);
    const rowId = Number(id);
    if (Number.isSafeInteger(rowId) && rowId > 0 && String(rowId) === id) completed.add(rowId);
  }
  return completed;
}

export function writeQuestCompletion(storage: QuestStorage, rowId: number, complete: boolean) {
  const key = `${questCompletionPrefix}${rowId}`;
  if (complete) storage.setItem(key, '1');
  else storage.removeItem(key);
}
