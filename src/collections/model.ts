export const categories = {
  mounts: 'Mounts',
  minions: 'Minions',
  music: 'Orchestrion Rolls',
  emotes: 'Emotes',
  barding: 'Chocobo Barding',
  accessories: 'Fashion Accessories',
  facewear: 'Facewear',
  hairstyles: 'Hairstyles',
  kits: "Framer’s Kits",
} as const;

export type Category = keyof typeof categories;
export const collectSections = {
  mounts: 'mounts', minions: 'minions', music: 'orchestrions', emotes: 'emotes',
  barding: 'bardings', accessories: 'fashions', facewear: 'facewear', hairstyles: 'hairstyles', kits: 'frames',
} as const satisfies Record<Category, string>;

export interface UnlockRoute {
  type: string;
  text: string;
  limited?: boolean;
  reference?: { sheet: 'Achievement' | 'Quest' | 'ContentFinderCondition'; rowId: number };
  requirement?: string;
  recipeRowId?: number;
}

export interface Acquisition {
  collectId?: number;
  item?: { rowId: number; name: string; marketable?: boolean };
  routes: UnlockRoute[];
  legacyEyewear?: boolean;
}

export interface CollectionEntry {
  sheet: string;
  rowId: number;
  category: Category;
  name: string;
  image: string;
  acquisition?: Acquisition;
  detail?: string;
  lore?: string;
  group?: string;
}

export interface CollectionCatalog {
  source: { version: string; schema: string; language: string };
  entries: CollectionEntry[];
}

export function entryKey(entry: Pick<CollectionEntry, 'sheet' | 'rowId'>) {
  return `${entry.sheet}:${entry.rowId}`;
}

export function normalizeSearch(text: string) {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').replace(/[,’']/g, '').toLowerCase().trim();
}

export function searchableCollectionText(entry: CollectionEntry) {
  const { item, routes } = entry.acquisition ?? {};
  const terms = [
    entry.name, entry.group, categories[entry.category], item?.name, item?.marketable && 'Market Board',
    entry.category === 'music' && entry.detail,
    ...(routes ?? []).flatMap(route => [route.type, route.text, route.requirement, route.limited && 'Limited time']),
  ];
  return normalizeSearch(terms.filter(Boolean).join('\n'));
}

export function sourceSummary(entry: CollectionEntry) {
  const methods = [...new Set(entry.acquisition?.routes.map(route => route.type))];
  if (!methods.length) return entry.category === 'music' && entry.detail ? 'In-game hint' : 'Source unconfirmed';
  return methods.length > 1 ? methods[0] + ' +' + (methods.length - 1) : methods[0];
}
