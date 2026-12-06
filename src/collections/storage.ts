const prefix = 'ffxiv-completionist:2:collection:';
type StorageLike = Pick<Storage, 'key' | 'length' | 'getItem' | 'setItem' | 'removeItem'>;

export function isCollectionKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9]*:(0|[1-9]\d*)$/.test(value)
    && Number.isSafeInteger(Number(value.split(':')[1]));
}

export function isCollectionChange(key: string | null) {
  return key === null || key.startsWith(prefix);
}

export function readCollected(storage: StorageLike) {
  const ids = new Set<string>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix) && storage.getItem(key) === '1') {
      const id = key.slice(prefix.length);
      if (isCollectionKey(id)) ids.add(id);
    }
  }
  return ids;
}

export function writeCollected(storage: StorageLike, id: string, collected: boolean) {
  if (!isCollectionKey(id)) throw new Error('Invalid collection entry.');
  if (collected) storage.setItem(prefix + id, '1');
  else storage.removeItem(prefix + id);
}

export function importCollected(storage: StorageLike, ids: string[] | undefined, merge: boolean, finish: () => void) {
  if (!ids) return finish(); // Older 2.0 exports only contain quest progress.
  const previous = readCollected(storage);
  const next = new Set(merge ? [...previous, ...ids] : ids);
  const changed: string[] = [];
  try {
    for (const id of new Set([...previous, ...next])) {
      if (previous.has(id) === next.has(id)) continue;
      writeCollected(storage, id, next.has(id));
      changed.push(id);
    }
    finish();
  } catch (error) {
    for (const id of changed.reverse()) writeCollected(storage, id, previous.has(id));
    throw error;
  }
}
