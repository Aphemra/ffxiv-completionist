import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

export interface QuestPins {
  version: string;
  schema: string;
  language: string;
}

export async function requestQuestData(
  path: string,
  pins?: QuestPins,
  query: Record<string, string> = {},
) {
  const url = new URL(`https://v2.xivapi.com/api/sheet/Quest${path}`);
  url.search = new URLSearchParams({
    language: 'en',
    ...pins,
    fields: 'Name,ClassJobLevel',
    ...(!pins ? { limit: '1' } : {}),
    ...query,
  }).toString();

  let data: unknown;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
    }
    data = await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not fetch quest data from XIVAPI: ${message}`, { cause: error });
  }

  if (
    typeof data !== 'object' || data === null ||
    !('version' in data) || typeof data.version !== 'string' || !data.version.trim() ||
    !('schema' in data) || typeof data.schema !== 'string' || !data.schema.trim() ||
    (pins && (data.version !== pins.version || data.schema !== pins.schema))
  ) {
    throw new Error('XIVAPI returned an unexpected game version or schema.');
  }

  return { ...data, version: data.version, schema: data.schema };
}

export async function resolveQuestPins(): Promise<QuestPins> {
  const { version, schema } = await requestQuestData('');
  return { version, schema, language: 'en' };
}

export function normalizeQuest(row: unknown, rowId: number) {
  if (
    typeof row !== 'object' || row === null ||
    !('row_id' in row) || row.row_id !== rowId
  ) {
    throw new Error(`XIVAPI did not return expected quest row ${rowId}.`);
  }

  if (!('fields' in row) || typeof row.fields !== 'object' || row.fields === null) {
    throw new Error('The XIVAPI quest row is missing its fields.');
  }

  const { fields } = row;
  const name = 'Name' in fields ? fields.Name : undefined;
  const levels = 'ClassJobLevel' in fields ? fields.ClassJobLevel : undefined;
  const level: unknown = Array.isArray(levels) ? levels[0] : undefined;

  // XIVAPI includes an in-game icon before some quest names.
  const displayName = typeof name === 'string' ? name.trim().replace(/^[\uE0BE\uE0BF]\s*/, '') : '';
  if (!displayName) {
    throw new Error('The XIVAPI quest row is missing its name.');
  }

  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) {
    throw new Error('The XIVAPI quest row has an invalid level.');
  }

  return { rowId, name: displayName, level };
}


const outputDirectory = new URL('../../src/data/quests/', import.meta.url);

export async function fetchQuestRows(rowIds: readonly number[], pins: QuestPins) {
  const data = await requestQuestData('', pins, { rows: rowIds.join(',') });
  if (!('rows' in data) || !Array.isArray(data.rows) || data.rows.length !== rowIds.length) {
    throw new Error(`Expected ${rowIds.length} quest rows from XIVAPI.`);
  }

  const rows: unknown[] = data.rows;
  return rowIds.map((rowId) => normalizeQuest(rows.find((row) =>
    typeof row === 'object' && row !== null && 'row_id' in row && row.row_id === rowId,
  ), rowId));
}

export async function writeQuestData(filename: string, data: unknown) {
  const file = new URL(filename, outputDirectory);
  await mkdir(new URL('.', file), { recursive: true });
  await writeJsonAtomically(file, data);
}

export async function writeJsonAtomically(file: URL, data: unknown) {
  const temporaryFile = new URL(file);
  temporaryFile.pathname += `-${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await rename(temporaryFile, file);
  } finally {
    await rm(temporaryFile, { force: true });
  }
}

export async function readQuestData<T>(filename: string): Promise<T> {
  return JSON.parse(await readFile(new URL(filename, outputDirectory), 'utf8')) as T;
}

export async function readCollectionPins(filename: string, fallback: QuestPins) {
  try {
    const { source: { version, schema, language } } =
      await readQuestData<{ source: QuestPins }>(filename);
    return { version, schema, language };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return fallback;
    throw error;
  }
}
