import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';

const source = {
  provider: 'xivapi',
  sheet: 'Quest',
  rowId: 65564,
  version: 'a72e645591e5bf8b',
  schema: 'exdschema@2:rev:e773c41a90aed788cf4c1c48469fa85618ef01fb',
  language: 'en',
} as const;

const outputDirectory = new URL('../../src/data/', import.meta.url);
const outputFile = new URL('quest-preview.json', outputDirectory);

function normalizeQuest(row: unknown) {
  if (
    typeof row !== 'object' || row === null ||
    !('row_id' in row) || row.row_id !== source.rowId ||
    !('version' in row) || row.version !== source.version ||
    !('schema' in row) || row.schema !== source.schema
  ) {
    throw new Error('XIVAPI returned an unexpected quest row, game version, or schema.');
  }

  if (!('fields' in row) || typeof row.fields !== 'object' || row.fields === null) {
    throw new Error('The XIVAPI quest row is missing its fields.');
  }

  const { fields } = row;
  const name = 'Name' in fields ? fields.Name : undefined;
  const levels = 'ClassJobLevel' in fields ? fields.ClassJobLevel : undefined;
  const level: unknown = Array.isArray(levels) ? levels[0] : undefined;

  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('The XIVAPI quest row is missing its name.');
  }

  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) {
    throw new Error('The XIVAPI quest row has an invalid level.');
  }

  return { name: name.trim(), level, source };
}

export async function fetchQuestPreview() {
  const url = new URL(`https://v2.xivapi.com/api/sheet/${source.sheet}/${source.rowId}`);
  url.search = new URLSearchParams({
    version: source.version,
    schema: source.schema,
    language: source.language,
    fields: 'Name,ClassJobLevel',
  }).toString();

  let row: unknown;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
    }
    row = await response.json();
  } catch (error) {
    throw new Error(`Could not fetch quest ${source.rowId} from XIVAPI: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }

  const quest = normalizeQuest(row);
  const temporaryFile = new URL(`.quest-preview-${randomUUID()}.tmp`, outputDirectory);

  await mkdir(outputDirectory, { recursive: true });
  try {
    await writeFile(temporaryFile, `${JSON.stringify(quest, null, 2)}\n`, 'utf8');
    await rename(temporaryFile, outputFile);
  } finally {
    await rm(temporaryFile, { force: true });
  }

  return quest;
}
