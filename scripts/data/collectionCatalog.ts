import { addUnlockConditions } from './collectionUnlocks.js';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { requestSheetData, searchRows, writeJsonAtomically, type XivapiPins } from './xivapi.js';
import { categories, entryKey, type Category, type CollectionCatalog, type CollectionEntry } from '../../src/collections/model.js';

export const catalogFile = new URL('../../src/data/collections/catalog.json', import.meta.url);
const reviewFile = new URL('../../collections-review.local', import.meta.url);
type Fields = Record<string, unknown>;
interface Row { row_id: number; fields: Fields; transient?: Fields }

function object(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {};
}
function string(value: unknown) { return typeof value === 'string' ? value.trim() : ''; }
function icon(value: unknown) {
  const image = object(value);
  return image.id && typeof image.path === 'string' ? image.path : '';
}
function linked(value: unknown) { return object(object(value).fields); }

async function sheetRows(sheet: string, fields: string, pins: XivapiPins, transient = '') {
  const rows: Row[] = [];
  let after = -1;
  while (true) {
    const page = await requestSheetData(sheet, '', pins, {
      fields, transient, limit: '500', ...(after >= 0 ? { after: String(after) } : {}),
    });
    if (!('rows' in page) || !Array.isArray(page.rows)) throw new Error(`Missing ${sheet} rows.`);
    if (!page.rows.length) return rows;
    for (const row of page.rows) {
      if (!Number.isSafeInteger(row.row_id) || row.row_id <= after || !row.fields) throw new Error(`Invalid ${sheet} page.`);
      rows.push(row);
      after = row.row_id;
    }
  }
}

export async function buildCatalog(pins: XivapiPins): Promise<CollectionCatalog> {
  const entries: CollectionEntry[] = [];
  function add(category: Category, sheet: string, rowId: number, name: unknown, image: unknown,
    detail?: unknown, group?: unknown, lore?: unknown) {
    const title = string(name);
    if (!title || !icon(image)) return;
    entries.push({ category, sheet, rowId, name: title.charAt(0).toUpperCase() + title.slice(1), image: icon(image),
      ...(string(group) && { group: string(group) }), ...(string(detail) && { detail: string(detail) }),
      ...(string(lore) && { lore: string(lore) }) });
  }
  const descriptions = 'Description,DescriptionEnhanced';
  for (const { row_id, fields: f, transient: t } of await sheetRows('Mount', 'Singular,Icon,UIPriority,ExtraSeats', pins, descriptions)) {
    if (Number(f.UIPriority) > 0) add('mounts', 'Mount', row_id, f.Singular, f.Icon, t?.Description,
      Number(f.ExtraSeats) > 0 ? `${Number(f.ExtraSeats) + 1} seats` : 'Single rider', t?.DescriptionEnhanced);
  }
  for (const { row_id, fields: f, transient: t } of await sheetRows('Companion', 'Singular,Icon,Order,MinionRace.Name,Behavior.Name', pins, descriptions)) {
    if (Number(f.Order) > 0 && string(t?.Description)) add('minions', 'Companion', row_id, f.Singular, f.Icon, t?.Description,
      [linked(f.MinionRace).Name, linked(f.Behavior).Name].filter(Boolean).join(' · '), t?.DescriptionEnhanced);
  }
  const music = new Map((await sheetRows('OrchestrionUiparam', 'OrchestrionCategory.Name,OrchestrionCategory.Icon', pins))
    .map(row => [row.row_id, linked(row.fields.OrchestrionCategory)]));
  for (const { row_id, fields: f } of await sheetRows('Orchestrion', 'Name,Description', pins)) {
    const section = music.get(row_id);
    add('music', 'Orchestrion', row_id, f.Name, section?.Icon, f.Description, section?.Name);
  }
  for (const { row_id, fields: f } of await sheetRows('Emote', 'Name,Icon,UnlockLink,TextCommand.Command,EmoteCategory.Name', pins)) {
    if (Number(f.UnlockLink) > 0 && linked(f.TextCommand).Command) {
      add('emotes', 'Emote', row_id, f.Name, f.Icon, linked(f.TextCommand).Command, linked(f.EmoteCategory).Name);
    }
  }
  for (const { row_id, fields: f } of await sheetRows('BuddyEquip', 'Name,IconHead,IconBody,IconLegs', pins)) {
    const parts = [['Head', f.IconHead], ['Body', f.IconBody], ['Legs', f.IconLegs]].filter(([, image]) => icon(image));
    add('barding', 'BuddyEquip', row_id, f.Name, parts[0]?.[1], undefined, parts.map(([part]) => part).join(' · '));
  }
  for (const { row_id, fields: f, transient: t } of await sheetRows('Ornament', 'Singular,Icon', pins, 'Text')) {
    add('accessories', 'Ornament', row_id, f.Singular, f.Icon, t?.Text);
  }
  for (const { row_id, fields: f } of await sheetRows('GlassesStyle', 'Name,Icon,Glasses[].Name', pins)) {
    const colors = Array.isArray(f.Glasses) ? f.Glasses.map(v => string(linked(v).Name)).filter(Boolean) : [];
    add('facewear', 'GlassesStyle', row_id, f.Name, f.Icon, colors.join(', '), `${colors.length} variants`);
  }
  // A single hairstyle manual can appear on many race and gender customization rows.
  const manuals = new Set<number>();
  for (const { fields: f } of await sheetRows('CharaMakeCustomize', 'Icon,HintItem.Name,HintItem.Description', pins)) {
    const item = linked(f.HintItem);
    const rowId = Number(object(f.HintItem).row_id);
    if (rowId && !manuals.has(rowId) && icon(f.Icon) && /hairstyle/i.test(string(item.Description))) {
      manuals.add(rowId);
      add('hairstyles', 'Item', rowId, string(item.Name).replace(/^Modern Aesthetics\s*[-–]\s*/i, ''), f.Icon, item.Description);
    }
  }
  for (const { row_id, fields: f } of await searchRows('Item', '+ItemAction=2234', 'Name,Description,Icon', pins)) add('kits', 'Item', row_id, f.Name, f.Icon, f.Description);

  await addUnlockConditions(entries, pins);
  entries.sort((a, b) => a.sheet.localeCompare(b.sheet, 'en') || a.rowId - b.rowId);
  const ids = new Set(entries.map(entryKey));
  if (ids.size !== entries.length || Object.keys(categories).some(category => !entries.some(e => e.category === category))) {
    throw new Error('The import contains duplicate identities or an empty category.');
  }
  return { source: pins, entries };
}

export async function readCatalog(): Promise<CollectionCatalog> {
  return JSON.parse(await readFile(catalogFile, 'utf8'));
}

export async function runCollectionPatch(apply: boolean, requested?: XivapiPins) {
  const review = apply ? JSON.parse(await readFile(reviewFile, 'utf8').catch(() => {
    throw new Error('Run collections:check first.');
  })) : undefined;
  const pin = requested ?? review?.source ?? await requestSheetData('Mount', '', undefined, { fields: 'Icon' });
  const next = await buildCatalog({ version: pin.version, schema: pin.schema, language: 'en' });
  const digest = createHash('sha256').update(JSON.stringify(next)).digest('hex');
  const previous = await readCatalog().catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  const baseline = createHash('sha256').update(JSON.stringify(previous ?? null)).digest('hex');
  const before = new Map(previous?.entries.map(e => [entryKey(e), e]));
  const after = new Set(next.entries.map(entryKey));
  const changes: string[] = [];
  for (const entry of next.entries) {
    const old = before.get(entryKey(entry));
    if (!old || JSON.stringify(old) !== JSON.stringify(entry)) changes.push(`${old ? '~' : '+'} ${entryKey(entry)} ${entry.name}`);
  }
  for (const [key, entry] of before) if (!after.has(key)) changes.push(`- ${key} ${entry.name}`);
  if (apply) {
    if (review.digest !== digest || review.baseline !== baseline) throw new Error('The catalog or review has changed. Run collections:check again.');
    await mkdir(new URL('.', catalogFile), { recursive: true });
    await writeJsonAtomically(catalogFile, next);
  } else {
    await writeJsonAtomically(reviewFile, { source: next.source, digest, baseline, changes });
  }
  return `${apply ? 'Saved' : 'Reviewed'} ${next.entries.length} collectibles at ${pin.version}. ${changes.length} changed entries.` +
    (apply ? '' : ' See collections-review.local for individual changes.');
}
