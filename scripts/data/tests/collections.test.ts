import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { matchSources, parseFrameSources, rankedFrame } from '../collectSources.js';
import { requirementFor } from '../collectionUnlocks.js';
import { categories, entryKey, normalizeSearch, searchableCollectionText, type CollectionEntry } from '../../../src/collections/model.js';
import { importCollected, readCollected, writeCollected } from '../../../src/collections/storage.js';
import { assetKey } from '../../../src/images/gameAsset.js';
import { readCatalog } from '../collectionCatalog.js';
import { readCachedImage, synchronizeImages } from '../gameImages.js';

test('the catalog counts distinct unlocks, including facewear style zero', async () => {
  const { entries } = await readCatalog();
  assert.equal(new Set(entries.map(entryKey)).size, entries.length);
  assert.deepEqual(new Set(entries.map(e => e.category)), new Set(Object.keys(categories)));
  assert.ok(entries.some(e => entryKey(e) === 'GlassesStyle:0'));
  assert.equal(entries.filter(e => e.name === 'Minion of Light').length, 1);
  for (const entry of entries) assert.match(entry.image, /^ui\/icon\/\d{6}\/\d{6}\.tex$/);
});

test('save merge, replace and rollback preserve independent sheet identities', () => {
  const memory = new Map<string, string>();
  const storage = {
    get length() { return memory.size; },
    key: (i: number) => [...memory.keys()][i] ?? null,
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => { memory.set(key, value); },
    removeItem: (key: string) => { memory.delete(key); },
  };
  writeCollected(storage, 'Mount:1', true);
  importCollected(storage, ['Companion:1', 'GlassesStyle:0'], true, () => {});
  const merged = new Set(['Mount:1', 'Companion:1', 'GlassesStyle:0']);
  assert.deepEqual(readCollected(storage), merged);
  importCollected(storage, undefined, false, () => {});
  assert.deepEqual(readCollected(storage), merged);
  assert.throws(() => importCollected(storage, [], false, () => { throw Error('quest import failed'); }));
  assert.deepEqual(readCollected(storage), merged);
  importCollected(storage, ['Emote:1'], false, () => {});
  assert.deepEqual(readCollected(storage), new Set(['Emote:1']));
});

test('cached images can be vendored offline and same-path updates get new content hashes', async t => {
  const directory = await mkdtemp(fileURLToPath(new URL('../../../node_modules/ffxiv-image-test-', import.meta.url)));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const root = pathToFileURL(directory + sep);
  const manifest = new URL('src/data/images/vendor.json', root);
  await mkdir(new URL('.', manifest), { recursive: true });
  await writeFile(manifest, '{}');
  const asset = { version: 'first', path: 'ui/icon/004000/004001.tex' };
  const next = { ...asset, version: 'second' };
  let content = Buffer.from('89504e470d0a1a0a01', 'hex');
  const fetchImage = t.mock.method(globalThis, 'fetch', async () => new Response(content));
  await synchronizeImages('cache', [asset, asset], root);
  assert.equal(fetchImage.mock.callCount(), 1);
  assert.deepEqual(await readCachedImage(asset, root), content);
  assert.equal(await readCachedImage(next, root), undefined);
  await synchronizeImages('vendor', [asset], root);
  assert.equal(fetchImage.mock.callCount(), 1);
  content = Buffer.from('89504e470d0a1a0a02', 'hex');
  await synchronizeImages('vendor', [next], root);
  assert.equal(fetchImage.mock.callCount(), 2);
  const map = JSON.parse(await readFile(manifest, 'utf8'));
  assert.notEqual(map[assetKey(asset)], map[assetKey(next)]);
  assert.deepEqual(await readFile(new URL('public/game-images/' + map[assetKey(next)] + '.png', root)), content);
  content = Buffer.from('invalid');
  await assert.rejects(synchronizeImages('check', [next], root), /Invalid PNG/);
  assert.deepEqual(JSON.parse(await readFile(manifest, 'utf8')), map);
  assert.deepEqual(await readCachedImage(next, root), Buffer.from('89504e470d0a1a0a02', 'hex'));
});

test('facewear styles use the matching name, hairstyle manuals use item IDs, and empty sources stay unknown', () => {
  const style: CollectionEntry = { sheet: 'GlassesStyle', rowId: 1, category: 'facewear', name: 'Shaded Spectacles', image: '' };
  const hair: CollectionEntry = { sheet: 'Item', rowId: 13704, category: 'hairstyles', name: 'Curls', image: '' };
  matchSources([style], 'facewear', [
    { id: 1, item_id: 44259, name: 'Oval Spectacles', sources: [{ type: 'Gold Saucer', text: '100,000 MGP' }] },
    { id: 2, item_id: 44260, name: 'Shaded Spectacles', sources: [{ type: 'PvP', text: 'PvP Series 1 - Level 15' }] },
  ]);
  assert.equal(style.acquisition?.collectId, 2);
  assert.equal(style.acquisition?.routes[0].type, 'PvP');
  matchSources([hair], 'hairstyles', [{ id: 287, name: 'Curls', item_id: 13704, sources: [] }]);
  assert.equal(hair.acquisition?.collectId, 287);
  assert.deepEqual(hair.acquisition?.routes, []);
});

test('frame listings preserve linked quests, time limits, and exact season matches', () => {
  const rows = parseFrameSources(`<table><tr class="collectable"><td><a class="name" href="/frames/137">Frame</a></td>
    <td class="sources"><span class="source source-quest"><a href="/database/quest/71026/link">One &amp; Two</a></span>
    <span class="source source-pvp">Series 1<i class="far fa-clock"></i></span></td></tr></table>`);
  assert.equal(rows.get(137)?.[0].related_id, 71026);
  assert.equal(rows.get(137)?.[0].text, 'One & Two');
  assert.equal(rows.get(137)?.[1].limited, true);
  assert.equal(rankedFrame("Season Twenty-one Bronze Framer's Kit")?.name, 'Bronze Conflict 21');
  assert.equal(rankedFrame("Bard Framer's Kit"), undefined);
  assert.throws(() => parseFrameSources('<html></html>'));
});

test('searchable acquisition data includes alternate sources, requirements and unlock items', async () => {
  const { entries } = await readCatalog();
  function find(key: string) {
    const entry = entries.find(e => entryKey(e) === key);
    assert.ok(entry);
    return searchableCollectionText(entry);
  }
  assert.match(find('Mount:1'), /vorsaile heuloix/);
  assert.match(find('Mount:1'), /chocobo whistle/);
  assert.match(find('GlassesStyle:0'), /100000 mgp/);
  assert.match(find('Item:13704'), /modern aesthetics/);
  const hive = entries.find(e => e.name === 'Hive Barding');
  assert.ok(hive);
  assert.match(searchableCollectionText(hive), /master armorer iii/);
  assert.equal(normalizeSearch("Ul'dah"), 'uldah');
  assert.equal(requirementFor({ type: 'Trial', text: 'A different duty', reference: { sheet: 'ContentFinderCondition', rowId: 1 } },
    { Name: 'Test', ClassJobLevelRequired: 50 }), undefined);
});
