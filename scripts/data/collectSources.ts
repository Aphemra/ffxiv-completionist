import { load } from 'cheerio/slim';
import { collectSections, type Category, type CollectionEntry, type UnlockRoute } from '../../src/collections/model.js';

interface SourceRecord {
  type: string;
  text: string;
  related_id?: number | null;
  related_type?: string | null;
  limited?: boolean;
}

interface CollectRecord {
  id: number;
  name: string;
  item_id: number | null;
  sources?: SourceRecord[];
}

async function download(path: string) {
  const response = await fetch('https://ffxivcollect.com/' + path, { signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`FFXIV Collect ${path} returned HTTP ${response.status}.`);
  return response;
}

// Frame API records omit the sources shown in the public frame index.
export function parseFrameSources(html: string) {
  const $ = load(html);
  const sources = new Map<number, SourceRecord[]>();
  $('tr.collectable').each((_, row) => {
    const id = Number($(row).find('a.name').attr('href')?.match(/^\/frames\/(\d+)$/)?.[1]);
    if (!id) return;
    const methods: SourceRecord[] = [];
    $(row).find('.sources .source').each((_, node) => {
      const element = $(node);
      const slug = element.attr('class')?.match(/\bsource-([\w-]+)/)?.[1];
      const text = element.text().trim();
      if (!slug || !text) return;
      const labels: Record<string, string> = { pvp: 'PvP', fate: 'FATE', 'v-c-dungeon': 'V&C Dungeon' };
      const type = labels[slug] ?? slug.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
      const link = element.find('a').attr('href')?.match(/^\/database\/(achievement|quest|instance)\/(\d+)\/link$/);
      methods.push({ type, text, limited: element.find('.fa-clock').length > 0,
        related_id: link ? Number(link[2]) : null, related_type: link && link[1][0].toUpperCase() + link[1].slice(1) });
    });
    sources.set(id, methods);
  });
  if (![...sources.values()].some(rows => rows.length)) throw new Error('Could not read the FFXIV Collect frame sources.');
  return sources;
}

const seasons = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
  'Twenty', 'Twenty-one', 'Twenty-two'];

// Ranked portrait rewards have no Item ID in Collect. Match the full rank and season together.
export function rankedFrame(name: string) {
  const match = /^(?:Season ([\w-]+) )?(Final Conflict|Endless Conflict|Rising Conflict|Bronze|Silver|Gold|Platinum|Diamond|Crystal|Omega|Ultima) Framer's Kit$/.exec(name);
  if (!match) return;
  const season = seasons.indexOf(match[1] ?? 'One') + 1;
  if (!season) return;
  return { season, name: match[2].replace(/ Conflict$/, '') + ' Conflict ' + season };
}

function route(source: SourceRecord): UnlockRoute {
  const type = source.type.trim();
  const text = source.text.replace(/\*([^*]+)\*/g, '$1').trim();
  const sheet = source.related_type === 'Instance' ? 'ContentFinderCondition' : source.related_type;
  const rowId = source.related_id;
  const result: UnlockRoute = { type, text };
  if (source.limited || type === 'Event') result.limited = true;
  if (rowId && Number.isSafeInteger(rowId) && rowId > 0 &&
    (sheet === 'Achievement' || sheet === 'Quest' || sheet === 'ContentFinderCondition')) {
    result.reference = { sheet, rowId };
  }
  return result;
}

export function matchSources(entries: CollectionEntry[], category: Category, records: CollectRecord[]) {
  const byId = new Map(records.map(row => [row.id, row]));
  const byItem = new Map(records.filter(row => row.item_id).map(row => [row.item_id, row]));
  const byName = new Map(records.map(row => [row.name.toLowerCase(), row]));
  for (const entry of entries) {
    if (entry.category !== category) continue;
    const rank = category === 'kits' ? rankedFrame(entry.name) : undefined;
    let record: CollectRecord | undefined;
    if (rank) record = byName.get(rank.name.toLowerCase());
    else if (entry.sheet === 'Item') record = byItem.get(entry.rowId);
    else if (category === 'facewear') record = byName.get(entry.name.toLowerCase());
    else record = byId.get(entry.rowId);
    if (!record || (entry.sheet !== 'Item' && record.name.toLowerCase() !== entry.name.toLowerCase())) continue;
    if (!Array.isArray(record.sources)) throw new Error(`Missing sources for ${category}/${record.id}`);
    const routes = record.sources.map(route).filter(r => r.text && !/^(unknown|\?+)$/i.test(r.text));
    if (rank) {
      for (const r of routes) {
        if (r.text === 'Crystalline Conflict Season Reward') r.text = `Crystalline Conflict · Season ${rank.season} ranking reward`;
      }
    }
    routes.sort((a, b) => a.type.localeCompare(b.type, 'en') || a.text.localeCompare(b.text, 'en'));
    entry.acquisition = { collectId: record.id, routes };
    const itemId = entry.sheet === 'Item' ? entry.rowId : record.item_id;
    if (itemId && Number.isSafeInteger(itemId) && itemId > 0) entry.acquisition.item = { rowId: itemId, name: '' };
  }
}

export async function addCollectSources(entries: CollectionEntry[]) {
  for (const category of Object.keys(collectSections) as Category[]) {
    const endpoint = collectSections[category];
    const response = await download(`api/${endpoint}?language=en`);
    const data = await response.json() as { results: CollectRecord[]; count: number };
    if (!Array.isArray(data.results) || !data.results.length || data.results.length !== data.count ||
      data.results.some(row => !Number.isSafeInteger(row.id) || !row.name || typeof row.name !== 'string')) {
      throw new Error(`Invalid FFXIV Collect ${endpoint} response.`);
    }
    if (category === 'kits') {
      const frames = parseFrameSources(await (await download('frames?locale=en')).text());
      for (const row of data.results) row.sources = frames.get(row.id);
    }
    matchSources(entries, category, data.results);
    if (!entries.some(entry => entry.category === category && entry.acquisition?.routes.length)) {
      throw new Error(`No matching sources for ${category}.`);
    }
  }
}
