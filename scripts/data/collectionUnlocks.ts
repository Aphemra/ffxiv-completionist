import type { CollectionEntry, UnlockRoute } from '../../src/collections/model.js';
import { addCollectSources } from './collectSources.js';
import { requestSheetData, searchRows, type XivapiPins } from './xivapi.js';

const fields = {
  Item: 'Name,IsUntradable,ItemSearchCategory@as(raw)',
  Quest: 'Name,ClassJobLevel,IssuerStart.Singular,PlaceName.Name',
  Achievement: 'Name,Description',
  ContentFinderCondition: 'Name,ClassJobLevelRequired,ItemLevelRequired',
};
type Sheet = keyof typeof fields;
interface GameFields {
  Name: string;
  Description?: string;
  ClassJobLevel?: number[];
  IssuerStart?: { fields?: { Singular?: string } };
  PlaceName?: { fields?: { Name?: string } };
  ClassJobLevelRequired?: number;
  ItemLevelRequired?: number;
  IsUntradable?: boolean;
  'ItemSearchCategory@as(raw)'?: number;
}

async function readRows(sheet: Sheet, ids: Set<number>, pins: XivapiPins) {
  const result = new Map<number, GameFields>();
  const rows = [...ids].sort((a, b) => a - b);
  for (let start = 0; start < rows.length; start += 100) {
    const batch = rows.slice(start, start + 100);
    const page = await requestSheetData(sheet, '', pins, {
      fields: fields[sheet], transient: '', rows: batch.join(','),
    });
    if (!('rows' in page) || !Array.isArray(page.rows)) throw new Error(`Invalid ${sheet} response.`);
    for (const row of page.rows) {
      if (!batch.includes(row.row_id) || result.has(row.row_id) || typeof row.fields?.Name !== 'string') {
        throw new Error(`Invalid ${sheet} unlock reference.`);
      }
      result.set(row.row_id, row.fields);
    }
  }
  return result;
}

function normalize(name: string) {
  return name.toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
}

export function requirementFor(route: UnlockRoute, row: GameFields) {
  // Some community pointers describe a related duty or quest rather than the actual source.
  if (!row.Name || normalize(route.text) !== normalize(row.Name)) return;
  switch (route.reference?.sheet) {
    case 'Achievement': return row.Description?.trim();
    case 'Quest': {
      const level = row.ClassJobLevel?.[0];
      return [level && `Level ${level}`, row.IssuerStart?.fields?.Singular, row.PlaceName?.fields?.Name]
        .filter(Boolean).join(' · ');
    }
    case 'ContentFinderCondition':
      return [row.ClassJobLevelRequired && `Level ${row.ClassJobLevelRequired}`,
        row.ItemLevelRequired && `Minimum item level ${row.ItemLevelRequired}`].filter(Boolean).join(' · ');
  }
}

// Patch 7.0 converted these legacy fashion accessories into facewear.
const converted = new Map([[22, 'Oval Spectacles'], [25, 'Shaded Spectacles'], [26, 'Classic Spectacles'], [32, 'Rose-colored Spectacles']]);

export async function addUnlockConditions(entries: CollectionEntry[], pins: XivapiPins) {
  await addCollectSources(entries);
  const ids = { Item: new Set<number>(), Quest: new Set<number>(), Achievement: new Set<number>(), ContentFinderCondition: new Set<number>() };
  for (const entry of entries) {
    const style = entry.sheet === 'Ornament' && converted.get(entry.rowId);
    if (style) {
      entry.acquisition = { legacyEyewear: true, routes: [{ type: 'Legacy accessory',
        text: `Replaced by ${style} in Facewear. If you owned this accessory before patch 7.0, speak to a Calamity salvager in Gridania, Limsa Lominsa, or Ul’dah for a free exchange.` }] };
    }
    const acquisition = entry.acquisition;
    if (!acquisition) continue;
    if (acquisition.item) ids.Item.add(acquisition.item.rowId);
    for (const { reference } of acquisition.routes) if (reference) ids[reference.sheet].add(reference.rowId);
  }
  const rows = {
    Item: await readRows('Item', ids.Item, pins),
    Quest: await readRows('Quest', ids.Quest, pins),
    Achievement: await readRows('Achievement', ids.Achievement, pins),
    ContentFinderCondition: await readRows('ContentFinderCondition', ids.ContentFinderCondition, pins),
  };
  for (const { acquisition } of entries) {
    if (!acquisition) continue;
    const { item } = acquisition;
    if (item) {
      const row = rows.Item.get(item.rowId);
      if (row?.Name) {
        item.name = row.Name;
        if (row.IsUntradable === false && Number(row['ItemSearchCategory@as(raw)']) > 0) item.marketable = true;
      } else delete acquisition.item;
    }
    for (const route of acquisition.routes) {
      const ref = route.reference;
      if (!ref) continue;
      const row = rows[ref.sheet].get(ref.rowId);
      const requirement = row && requirementFor(route, row);
      if (requirement) route.requirement = requirement;
    }
  }
  await addRecipeRequirements(entries, pins);
}

const crafters = ['Carpenter', 'Blacksmith', 'Armorer', 'Goldsmith', 'Leatherworker', 'Weaver', 'Alchemist', 'Culinarian'];

async function addRecipeRequirements(entries: CollectionEntry[], pins: XivapiPins) {
  const byItem = new Map<number, UnlockRoute[]>();
  for (const { acquisition } of entries) {
    const routes = acquisition?.routes.filter(r => r.type === 'Crafting' && r.text.startsWith('Crafted by '));
    if (acquisition?.item && routes?.length) byItem.set(acquisition.item.rowId, routes);
  }
  const ids = [...byItem.keys()];
  const fields = 'ItemResult@as(raw),CraftType@as(raw),RecipeLevelTable.ClassJobLevel,SecretRecipeBook.Name,RequiredCraftsmanship,RequiredControl';
  for (let i = 0; i < ids.length; i += 50) {
    const query = ids.slice(i, i + 50).map(id => 'ItemResult=' + id).join(' ');
    const recipes = await searchRows('Recipe', query, fields, pins);
    for (const recipe of recipes) {
      const f = recipe.fields;
      const job = crafters[Number(f['CraftType@as(raw)'])];
      const routes = byItem.get(Number(f['ItemResult@as(raw)']));
      const level = (f.RecipeLevelTable as { fields?: { ClassJobLevel?: number } })?.fields?.ClassJobLevel;
      const book = (f.SecretRecipeBook as { fields?: { Name?: string } })?.fields?.Name;
      if (!routes || !job || !level) continue;
      for (const route of routes) {
        if (!route.text.startsWith('Crafted by ' + job) || (route.recipeRowId && route.recipeRowId < recipe.row_id)) continue;
        route.recipeRowId = recipe.row_id;
        route.requirement = [
          'Level ' + level, book,
          f.RequiredCraftsmanship && f.RequiredCraftsmanship + ' Craftsmanship',
          f.RequiredControl && f.RequiredControl + ' Control',
        ].filter(Boolean).join(' · ');
      }
    }
  }
}
