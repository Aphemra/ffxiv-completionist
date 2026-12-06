import { mkdir, readFile } from 'node:fs/promises';
import { requestSheetData, writeJsonAtomically, type XivapiPins as QuestPins } from './xivapi.js';

export { requestSheetData, writeJsonAtomically, type QuestPins };

export function requestQuestData(path: string, pins?: QuestPins, query?: Record<string, string>) {
  return requestSheetData('Quest', path, pins, query);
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

function rewardInteger(fields: unknown, field: string, rowId: number) {
  const value = typeof fields === 'object' && fields !== null ? Reflect.get(fields, field) : undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Row ${rowId} has an invalid ${field} reward input.`);
  }
  return value;
}

async function fetchQuestExperienceTable(pins: QuestPins) {
  const data = await requestSheetData('ParamGrow', '', pins, {
    limit: '500',
    fields: 'ScaledQuestXP,QuestExpModifier',
  });
  if (!('rows' in data) || !Array.isArray(data.rows) || !data.rows.length) {
    throw new Error('XIVAPI returned an empty ParamGrow experience table.');
  }
  const table = new Map<number, number>();
  for (const row of data.rows) {
    const level: unknown = row?.row_id;
    if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 0 || table.has(level)) {
      throw new Error('XIVAPI returned an invalid or duplicate ParamGrow level.');
    }
    const scaledXp = rewardInteger(row.fields, 'ScaledQuestXP', level);
    const modifier = rewardInteger(row.fields, 'QuestExpModifier', level);
    table.set(level, scaledXp * modifier);
  }
  return table;
}

const experienceTables = new Map<string, ReturnType<typeof fetchQuestExperienceTable>>();

function getQuestExperienceTable(pins: QuestPins) {
  const key = JSON.stringify([pins.version, pins.schema, pins.language]);
  const existing = experienceTables.get(key);
  if (existing) return existing;
  const pending = fetchQuestExperienceTable(pins).catch((error) => {
    experienceTables.delete(key);
    throw error;
  });
  experienceTables.set(key, pending);
  return pending;
}

export async function fetchQuestRows(rowIds: readonly number[], pins: QuestPins) {
  const data = await requestQuestData('', pins, {
    rows: rowIds.join(','),
    fields: 'Name,ClassJobLevel,GilReward,ExpFactor',
  });
  if (!('rows' in data) || !Array.isArray(data.rows) || data.rows.length !== rowIds.length) {
    throw new Error(`Expected ${rowIds.length} quest rows from XIVAPI.`);
  }

  const rows = new Map(data.rows.map((row) => [row?.row_id, row]));
  const quests = rowIds.map((rowId) => {
    const row = rows.get(rowId);
    return {
      quest: normalizeQuest(row, rowId),
      gil: rewardInteger(row?.fields, 'GilReward', rowId),
      factor: rewardInteger(row?.fields, 'ExpFactor', rowId),
    };
  });
  const table = quests.some(({ factor }) => factor > 0) ? await getQuestExperienceTable(pins) : undefined;
  return quests.map(({ quest, gil, factor }) => {
    const levelValue = table?.get(quest.level);
    if (levelValue === undefined && factor > 0) {
      throw new Error(`Quest row ${quest.rowId} could not resolve ParamGrow level ${quest.level}.`);
    }
    const experience = Math.floor(factor * (levelValue ?? 0) / 100);
    return { ...quest, rewards: { gil, experience } };
  });
}

export async function writeQuestData(filename: string, data: unknown) {
  const file = new URL(filename, outputDirectory);
  await mkdir(new URL('.', file), { recursive: true });
  await writeJsonAtomically(file, data);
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
