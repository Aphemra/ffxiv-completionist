import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';

export interface XivapiPins {
  version: string;
  schema: string;
  language: string;
}

export async function requestSheetData(
  sheet: string,
  path: string,
  pins?: XivapiPins,
  query: Record<string, string> = {},
) {
  const url = new URL(`https://v2.xivapi.com/api/sheet/${sheet}${path}`);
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
      const reason = (await response.text()).slice(0, 500);
      throw new Error(`HTTP ${response.status} ${response.statusText}: ${reason}`);
    }
    data = await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not fetch ${sheet} data from XIVAPI: ${message}`, { cause: error });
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

export async function searchRows(sheet: string, query: string, fields: string, pins: XivapiPins) {
  const rows: { row_id: number; fields: Record<string, unknown> }[] = [];
  let cursor: string | undefined;
  const seen = new Set<string>();
  do {
    const url = new URL('https://v2.xivapi.com/api/search');
    url.search = new URLSearchParams({ ...pins, fields, limit: '100',
      ...(cursor ? { cursor } : { sheets: sheet, query }),
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${sheet} lookup failed (HTTP ${response.status}).`);
    const data = await response.json() as { version: string; schema: string; results: unknown; next?: unknown };
    if (data.version !== pins.version || data.schema !== pins.schema || !Array.isArray(data.results)) {
      throw new Error('Unexpected XIVAPI search response.');
    }
    for (const row of data.results) {
      if (row.sheet !== sheet || !Number.isSafeInteger(row.row_id) || !row.fields) throw new Error('Invalid XIVAPI search result.');
      rows.push(row);
    }
    if (data.next != null && typeof data.next !== 'string') throw new Error('Invalid XIVAPI search cursor.');
    cursor = typeof data.next === 'string' ? data.next : undefined;
    if (cursor && seen.has(cursor)) throw new Error('Repeated XIVAPI search cursor.');
    if (cursor) seen.add(cursor);
  } while (cursor);
  return rows;
}
