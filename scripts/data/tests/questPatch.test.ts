import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import type { runQuestPatch } from '../questPatchReview.js';
import { msqCollections } from '../fetchMsqCollection.js';
import { classSideCollections, jobRoleCollections, questCollections, storyQuestCollections, tradeQuestCollections } from '../fetchQuestCollection.js';
import { arrCollectionFile } from '../fetchArrCollection.js';
import { normalizeQuest } from '../xivapiQuest.js';
import { buildQuestIndex } from '../../../src/questIndex.js';
import { buildQuestSearch } from '../../../src/questSearchIndex.js';
import {
  questCompletionPrefix, readQuestProgress, writeQuestCompletion,
} from '../../../src/questProgressStorage.js';

interface QuestRow {
  rowId: number;
  name: string;
  level: number;
  rewards: { gil: number; experience: number };
  nextRowIds?: number[];
  previousRowIds?: number[];
  startingCities?: string[];
}

const root = new URL('../../../', import.meta.url);
const bardFile = 'jobs/bard.json';
const arrFile = arrCollectionFile;
const target = { version: 'test-patch', schema: 'test-schema', language: 'en' };

async function readBundledCollection(filename: string) {
  return readFile(new URL(`src/data/quests/${filename}`, root), 'utf8');
}

test('quest search matches normalized names and distinguishes starting routes', () => {
  const row = { level: 1, rewards: { gil: 0, experience: 0 } };
  const search = buildQuestSearch(buildQuestIndex([{
    id: 'arr',
    title: 'ARR MSQ',
    category: 'msq',
    patch: '2.0',
    expansion: 'A Realm Reborn',
    quests: [
      { ...row, rowId: 1, name: 'Close to Home Again', level: 2 },
      { ...row, rowId: 2, name: 'Close to Home', startingCities: ['Gridania'] },
      { ...row, rowId: 3, name: 'Close to Home', startingCities: ['Limsa Lominsa'] },
      { ...row, rowId: 4, name: 'A Café’s Secret' },
    ],
  }]));
  assert.deepEqual(search.search(' CLOSE-to home ').map(({ rowId }) => rowId), [2, 3, 1]);
  assert.equal(search.search("cafe's secret")[0].rowId, 4);
  assert.match(search.labels.get(2) ?? '', /Gridania/);
  assert.match(search.labels.get(3) ?? '', /Limsa Lominsa/);
  assert.deepEqual(search.browseLinks.get(2), [{
    label: 'ARR MSQ',
    target: { category: 'msq', collectionId: 'arr', startingCity: 'Gridania' },
  }]);
  assert.deepEqual(search.search('...'), []);
  const details = {
    '2': { expansion: 'A Realm Reborn', start: { location: { zone: 'New Gridania' } },
      unlocks: [{ type: 'aether-current' }] },
  };
  const filters = { category: 'msq', expansion: 'A Realm Reborn', zone: 'New Gridania', unlock: 'aether-current' };
  assert.deepEqual(search.search('', filters, new Set(), details, true)
    .map(({ rowId }) => rowId), [2]);
  assert.deepEqual(search.search('close', filters, new Set([2]), details, true), []);
  assert.deepEqual(search.options(details).unlock, ['aether-current']);
  assert.deepEqual(search.options(details).zone, []);
  assert.deepEqual(search.options(details, { region: 'The Black Shroud', expansion: 'A Realm Reborn' }).zone, ['New Gridania']);
  assert.deepEqual(search.options(details, { expansion: 'A Realm Reborn' }).patch, ['2.0']);
  assert.deepEqual(search.search('', { region: 'The Black Shroud', patch: '2.0' }, new Set(), details)
    .map(({ rowId }) => rowId), [2]);
});

test('the quest index tracks shared rows and ordered questline membership', () => {
  const quest = { rowId: 1, name: 'Quest', level: 1, rewards: { gil: 0, experience: 0 } };
  const second = { ...quest, rowId: 2 };
  const index = buildQuestIndex([
    { id: 'region', title: 'Region', category: 'side', quests: [quest, second],
      questlines: [{ id: 'chain', title: 'Chain', rowIds: [2, 1] }] },
    { id: 'other', title: 'Other view', category: 'side', quests: [quest] },
  ]);
  assert.equal(index.questsById.size, 2);
  assert.equal(index.questsById.get(1), quest);
  assert.deepEqual(index.questlinesById.get('chain')?.rowIds, [2, 1]);
  assert.deepEqual(index.membershipsByRowId.get(1), [
    { collectionId: 'region', questlineIds: ['chain'] },
    { collectionId: 'other', questlineIds: [] },
  ]);
});

async function questCollectionFolders() {
  const entries = await readdir(new URL('src/data/quests/', root), { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
}

test('quest progress persists by row ID and stays separate from legacy or invalid keys', () => {
  const values = new Map([
    ['ffxiv-completionist:quest:65564', '1'],
    [`${questCompletionPrefix}invalid`, '1'],
    [`${questCompletionPrefix}065564`, '1'],
    [`${questCompletionPrefix}65564`, 'invalid'],
  ]);
  const storage = {
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };

  assert.equal(readQuestProgress(storage).size, 0);
  writeQuestCompletion(storage, 65564, true);
  writeQuestCompletion(storage, 66210, true);
  assert.deepEqual(readQuestProgress(storage), new Set([65564, 66210]));
  writeQuestCompletion(storage, 65564, false);
  assert.deepEqual(readQuestProgress(storage), new Set([66210]));
  assert.equal(values.get('ffxiv-completionist:quest:65564'), '1');
});

test('the XIVAPI quest-name icon is removed from the display name', () => {
  for (const icon of ['\uE0BE', '\uE0BF']) {
    const row = { row_id: 1, fields: { Name: `${icon} A Quest`, ClassJobLevel: [20] } };
    assert.deepEqual(normalizeQuest(row, 1), { rowId: 1, name: 'A Quest', level: 20 });
  }
});

test('all reviewed MSQ patches have unique quest coverage and valid links', async () => {
  const fileNames = await readdir(new URL('src/data/quests/msq/', root));
  assert.deepEqual(
    fileNames.sort().map((name) => `msq/${name}`),
    [arrFile, ...msqCollections.map(({ filename }) => filename)].sort(),
  );
  const allQuests = (JSON.parse(await readBundledCollection(arrFile)) as { quests: QuestRow[] }).quests;
  for (const { filename, rowIds } of msqCollections) {
    const { quests } = JSON.parse(await readBundledCollection(filename)) as { quests: QuestRow[] };
    assert.deepEqual(quests.map(({ rowId }) => rowId), rowIds, filename);
    allQuests.push(...quests);
  }
  const ids = new Set(allQuests.map(({ rowId }) => rowId));
  assert.equal(ids.size, allQuests.length);
  assert.equal(ids.size, 1045);
  for (const { rowId, previousRowIds, nextRowIds } of allQuests) {
    for (const link of [...previousRowIds ?? [], ...nextRowIds ?? []]) {
      assert.ok(ids.has(link), `MSQ row ${rowId} links to missing row ${link}`);
    }
  }
});

test('ARR starting cities converge on a shared quest stored once', async () => {
  const { quests } = JSON.parse(await readBundledCollection(arrFile)) as { quests: QuestRow[] };
  const byId = new Map(quests.map((quest) => [quest.rowId, quest]));
  assert.equal(byId.size, quests.length);
  assert.equal(quests.length, 210);

  const starts = [
    ['Gridania', 65621],
    ['Limsa Lominsa', 65644],
    ["Ul'dah", 66104],
  ] as const;

  for (const [city, firstRowId] of starts) {
    const visited = new Set<number>();
    const pending: number[] = [firstRowId];
    for (const id of pending) {
      if (visited.has(id)) continue;
      const quest = byId.get(id);
      assert.ok(quest, `Missing route link to ${id}`);
      visited.add(id);
      pending.push(...quest.nextRowIds ?? []);
    }
    const displayed = quests.filter((quest) => quest.startingCities?.includes(city));
    assert.equal(displayed[0].rowId, firstRowId);
    assert.equal(displayed.at(-1)?.rowId, 70058);
    assert.deepEqual(new Set(displayed.map(({ rowId }) => rowId)), visited);
  }
  assert.deepEqual(byId.get(66210)?.startingCities, ['Gridania', 'Limsa Lominsa']);
  assert.deepEqual(byId.get(65781)?.startingCities, starts.map(([city]) => city));
});

test('job and role snapshots match their definitions and contain unique quest rows', async () => {
  const files = await Promise.all(['jobs', 'roles'].map(async (category) =>
    (await readdir(new URL(`src/data/quests/${category}/`, root))).map((name) => `${category}/${name}`),
  ));
  assert.deepEqual(files.flat().sort(), jobRoleCollections.map(({ filename }) => filename).sort());
  assert.deepEqual(files.map((category) => category.length), [23, 17]);
  const seen = new Set<number>();
  for (const { filename, rowIds } of jobRoleCollections) {
    const { quests } = JSON.parse(await readBundledCollection(filename)) as { quests: QuestRow[] };
    assert.deepEqual(quests.map(({ rowId }) => rowId), rowIds, filename);
    for (const { rowId } of quests) {
      assert.ok(!seen.has(rowId), `Repeated job or role quest row ${rowId}`);
      seen.add(rowId);
    }
  }
  assert.equal(seen.size, 441);
});

test('class and side quests preserve membership, independent facets, and named questlines', async () => {
  const seen = new Set([...(await readBundledCollection(arrFile).then((json) =>
    (JSON.parse(json) as { quests: QuestRow[] }).quests.map(({ rowId }) => rowId),
  )), ...[...msqCollections, ...jobRoleCollections].flatMap(({ rowIds }) => rowIds)]);
  const expectedFiles = classSideCollections.map(({ filename }) => filename).sort();
  const actualFiles = (await Promise.all(['classes', 'side'].map(async (folder) =>
    (await readdir(new URL(`src/data/quests/${folder}/`, root))).map((filename) => `${folder}/${filename}`),
  ))).flat();
  assert.deepEqual(actualFiles.sort(), expectedFiles);
  assert.equal(expectedFiles.length, 53);

  let count = 0;
  for (const { filename, rowIds } of classSideCollections) {
    const snapshot = JSON.parse(await readBundledCollection(filename)) as {
      quests: (QuestRow & { facets?: { expansion?: string } })[];
      questlines?: { rowIds: number[] }[];
    };
    assert.deepEqual(snapshot.quests.map(({ rowId }) => rowId), rowIds, filename);
    for (const quest of snapshot.quests) {
      assert.ok(!seen.has(quest.rowId), `Repeated quest row ${quest.rowId}`);
      assert.ok(quest.facets?.expansion, `Missing expansion for quest row ${quest.rowId}`);
      seen.add(quest.rowId);
      count++;
    }
    for (const questline of snapshot.questlines ?? []) {
      assert.ok(questline.rowIds.length > 1 && questline.rowIds.every((id) => rowIds.includes(id)), filename);
    }
  }
  assert.equal(count, 1790);
});

test('crafting, gathering, and deliveries keep distinct rows and shared questlines', async () => {
  const arr = JSON.parse(await readBundledCollection(arrFile)) as { quests: QuestRow[] };
  const seen = new Set([
    ...arr.quests.map(({ rowId }) => rowId),
    ...[...msqCollections, ...jobRoleCollections, ...classSideCollections].flatMap(({ rowIds }) => rowIds),
  ]);
  const series = new Set<string>();
  let shared = 0;
  const files = await Promise.all(['crafting', 'gathering', 'deliveries'].map(async (folder) =>
    (await readdir(new URL(`src/data/quests/${folder}/`, root))).map((name) => `${folder}/${name}`),
  ));
  assert.deepEqual(files.map((category) => category.length), [8, 3, 18]);
  assert.deepEqual(files.flat().sort(), tradeQuestCollections.map(({ filename }) => filename).sort());
  for (const { filename, rowIds } of tradeQuestCollections) {
    const snapshot = JSON.parse(await readBundledCollection(filename)) as {
      quests: QuestRow[];
      series?: string;
      discipline?: string;
    };
    assert.deepEqual(snapshot.quests.map(({ rowId }) => rowId), rowIds, filename);
    if (filename.startsWith('deliveries/')) {
      assert.ok(snapshot.series, filename);
      series.add(snapshot.series);
      if (filename.endsWith('-shared.json')) {
        assert.equal(snapshot.discipline, undefined);
        shared++;
      } else {
        assert.ok(snapshot.discipline === 'crafting' || snapshot.discipline === 'gathering', filename);
      }
    }
    for (const { rowId } of snapshot.quests) {
      assert.ok(!seen.has(rowId), `Repeated quest row ${rowId}`);
      seen.add(rowId);
    }
  }
  assert.deepEqual([...series].sort(), ['Crystalline Mean', 'Studium', 'Wachumeqimeqi']);
  assert.equal(shared, 3);
  assert.equal(seen.size, 3609);
});

test('the bundled catalog covers every reviewed collection with unique quest row IDs', async () => {
  const expected = [arrFile, ...msqCollections.map(({ filename }) => filename),
    ...questCollections.map(({ filename }) => filename)];
  const folders = await questCollectionFolders();
  const actual = (await Promise.all(folders.map(async (folder) =>
    (await readdir(new URL(`src/data/quests/${folder}/`, root))).map((file) => `${folder}/${file}`),
  ))).flat();
  assert.deepEqual(actual.sort(), expected.sort());
  assert.equal(new Set(expected).size, 255);
  assert.equal(storyQuestCollections.length, 91);

  const seen = new Set<number>();
  const linked = new Set<number>();
  for (const filename of expected) {
    const snapshot = JSON.parse(await readBundledCollection(filename)) as {
      quests: QuestRow[];
      questlines?: { rowIds: number[] }[];
    };
    const rowIds = snapshot.quests.map(({ rowId }) => rowId);
    const definition = storyQuestCollections.find((collection) => collection.filename === filename);
    if (definition) assert.deepEqual(rowIds, definition.rowIds, filename);
    const members = new Set(rowIds);
    for (const questline of snapshot.questlines ?? []) {
      assert.ok(questline.rowIds.every((id) => members.has(id)), filename);
    }
    for (const { rowId, rewards } of snapshot.quests) {
      assert.ok(!seen.has(rowId), `Repeated catalog quest row ${rowId}`);
      assert.ok(Number.isSafeInteger(rewards.gil) && rewards.gil >= 0, `Invalid gil for row ${rowId}`);
      assert.ok(Number.isSafeInteger(rewards.experience) && rewards.experience >= 0, `Invalid EXP for row ${rowId}`);
      seen.add(rowId);
    }
    for (const { previousRowIds, nextRowIds } of snapshot.quests) {
      for (const link of [...previousRowIds ?? [], ...nextRowIds ?? []]) linked.add(link);
    }
  }
  assert.equal(seen.size, 5184);
  assert.deepEqual([...linked].filter((rowId) => !seen.has(rowId)), []);

  const { byRowId } = JSON.parse(await readBundledCollection('details.json')) as {
    byRowId: Record<string, {
      items?: { itemId: string }[];
      choices?: { itemId: string }[];
      unlocks?: { id: string; type: string; zone?: string; rewardItemId?: string }[];
      start?: { npc?: { name: string }; location?: { zone: string; x?: number; y?: number } };
      prerequisites?: { mode: string; quests: { rowId: number; name: string }[] };
      requiredDuties?: { name: string; relationship: string }[];
      currency?: { name: string; quantity: number };
      reputation?: { faction: string; quantity: number };
    }>;
  };
  const currents = new Set<string>();
  for (const [rowId, { items, choices, unlocks = [], start, prerequisites, requiredDuties, currency, reputation }] of Object.entries(byRowId)) {
    assert.ok(seen.has(Number(rowId)), `Quest details reference missing row ${rowId}`);
    assert.ok(start?.npc?.name || start?.location?.zone, `Missing reviewed quest start for row ${rowId}`);
    if (prerequisites) {
      assert.ok(['all', 'any'].includes(prerequisites.mode), rowId);
      assert.ok(prerequisites.quests.length > 0, rowId);
      for (const prerequisite of prerequisites.quests) {
        assert.ok(prerequisite.name && seen.has(prerequisite.rowId), rowId);
      }
    }
    for (const duty of requiredDuties ?? []) assert.equal(duty.relationship, 'required', rowId);
    if (currency) assert.ok(currency.name && Number.isSafeInteger(currency.quantity) && currency.quantity > 0, rowId);
    if (reputation) assert.ok(reputation.faction && Number.isSafeInteger(reputation.quantity) && reputation.quantity > 0, rowId);
    assert.equal(new Set(unlocks.map(({ id }) => id)).size, unlocks.length, rowId);
    const rewardIds = new Set([...(items ?? []), ...(choices ?? [])].map(({ itemId }) => itemId));
    for (const { id, type, zone, rewardItemId } of unlocks) {
      if (rewardItemId) assert.ok(rewardIds.has(rewardItemId), rowId);
      if (type === 'aether-current') {
        assert.ok(zone && !currents.has(id), id);
        currents.add(id);
      }
    }
  }
  assert.equal(currents.size, 151);
  assert.equal(Object.keys(byRowId).length, seen.size);
  assert.equal(byRowId['65564'].start?.location?.zone, 'New Gridania');
  assert.equal(byRowId['66621'].prerequisites?.quests[0].rowId, 65612);
  assert.deepEqual(byRowId['66219'].currency, { name: 'Serpent Seal', quantity: 300 });
  assert.deepEqual(byRowId['66793'].reputation, { faction: 'sylphs', quantity: 10 });
});

test('a reviewed Bard rebuild survives an incomplete ARR batch and retries safely', async (t) => {
  // Isolate snapshot and review writes from the working tree.
  const prefix = fileURLToPath(new URL('node_modules/quest-patch-test-', root));
  const directory = await mkdtemp(prefix);
  assert.equal(dirname(directory), dirname(prefix));
  const sandbox = pathToFileURL(`${directory}/`);
  t.after(() => rm(sandbox, { recursive: true, force: true }));

  await mkdir(new URL('scripts/data/', sandbox), { recursive: true });
  for (const filename of ['checkQuestPatch', 'questPatchReview', 'questCatalogDiff', 'questCurrentDiff', 'xivapi', 'xivapiQuest',
    'fetchArrCollection', 'arrQuestGraph', 'fetchMsqCollection', 'msqDefinitions',
    'fetchQuestCollection', 'jobRoleDefinitions', 'classSideDefinitions', 'tradeQuestDefinitions', 'storyQuestDefinitions',
    'linkedQuestCollection']) {
    await cp(new URL(`scripts/data/${filename}.ts`, root), new URL(`scripts/data/${filename}.ts`, sandbox));
  }
  await writeFile(new URL('package.json', sandbox), '{"type":"module"}');
  for (const folder of await questCollectionFolders()) {
    await mkdir(new URL(`src/data/quests/${folder}/`, sandbox), { recursive: true });
  }

  const bard = await readBundledCollection(bardFile);
  const arr = await readBundledCollection(arrFile);
  const snapshot = (file: string) => new URL(`src/data/quests/${file}`, sandbox);
  const drawer = await readBundledCollection('details.json');
  await writeFile(snapshot('details.json'), drawer);
  await writeFile(snapshot(bardFile), bard);
  await writeFile(snapshot(arrFile), arr);
  const collections = [
    ...msqCollections, ...questCollections.filter(({ filename }) => filename !== bardFile),
  ];
  const otherCollections = await Promise.all(collections.map(async ({ filename }) => {
    const content = await readBundledCollection(filename);
    await writeFile(snapshot(filename), content);
    return content;
  }));
  const quests = [bard, arr, ...otherCollections]
    .flatMap((json) => (JSON.parse(json) as { quests: QuestRow[] }).quests)
    .sort((a, b) => a.rowId - b.rowId);
  const byId = new Map(quests.map((quest) => [quest.rowId, quest]));
  const changedRow = 66621;
  const msqPatch = msqCollections[0];
  const changedMsqRow = msqPatch.rowIds[0];
  let levelIncrease = 1;
  let msqGilIncrease = 0;
  let failArr = false;
  let changeDrawerSources = false;

  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const params = url.searchParams;
    const version = params.get('version') ?? target.version;
    const schema = params.get('schema') ?? target.schema;
    if (url.pathname.endsWith('/AetherCurrentCompFlgSet')) {
      return Response.json({ version, schema, rows: [{ fields: {
        Territory: { fields: { PlaceName: { fields: { Name: 'Test zone' } } } },
        AetherCurrents: [{ row_id: 1, fields: {
          'Quest@as(raw)': changeDrawerSources && version === target.version ? changedMsqRow : changedRow,
        } }],
      } }] });
    }
    if (url.pathname.endsWith('/ParamGrow')) {
      const levels = [...new Set(quests.flatMap(({ level }) => [level, level + 1, level + 2]))];
      const rows = levels.map((row_id) => ({
        row_id, fields: { ScaledQuestXP: 25, QuestExpModifier: 4 },
      }));
      return Response.json({ version, schema, rows });
    }
    const ids = params.get('rows');
    const rows = ids === null
      ? quests.filter(({ rowId }) => rowId > Number(params.get('after'))).map((quest) => ({
        row_id: quest.rowId,
        fields: {
          Name: quest.name, 'PreviousQuest@as(raw)': [], PreviousQuestJoin: 1,
          ...(changeDrawerSources && version === target.version && quest.rowId === changedMsqRow
            ? { ItemCountReward: [2], IssuerStart: { value: 123 } } : {}),
        },
      }))
      : ids.split(',').map(Number).map((id) => {
        const quest = byId.get(id);
        assert.ok(quest);
        const level = quest.level + (id === changedRow ? levelIncrease : 0);
        return {
          row_id: id,
          fields: {
            Name: quest.name,
            ClassJobLevel: [level],
            GilReward: quest.rewards.gil + (id === changedMsqRow ? msqGilIncrease : 0),
            ExpFactor: quest.rewards.experience,
          },
        };
      });
    if (ids !== null && failArr && rows.some(({ row_id }) => row_id === 70058)) rows.pop();
    return Response.json({ version, schema, rows });
  });

  const { runQuestPatch: run }: { runQuestPatch: typeof runQuestPatch } =
    await import(new URL('scripts/data/questPatchReview.ts', sandbox).href);
  await assert.rejects(run(true), /No valid patch review/);
  assert.match(await run(false), /1 collection\(s\) would be rebuilt/);
  assert.equal(await readFile(snapshot(bardFile), 'utf8'), bard);

  failArr = true;
  await assert.rejects(run(true), /Expected \d+ quest rows/);
  failArr = false;
  levelIncrease = 2;
  await assert.rejects(run(true), /rebuild plan changed/);
  assert.equal(await readFile(snapshot(bardFile), 'utf8'), bard);
  assert.equal(await readFile(snapshot(arrFile), 'utf8'), arr);

  levelIncrease = 1;
  assert.match(await run(true), /1 collection\(s\) rebuilt/);
  assert.equal(await readFile(snapshot(arrFile), 'utf8'), arr);
  const updated = JSON.parse(await readFile(snapshot(bardFile), 'utf8'));
  assert.equal(updated.source.version, target.version);
  assert.equal(updated.quests.find((quest: QuestRow) => quest.rowId === changedRow).level,
    byId.get(changedRow)!.level + 1);
  assert.match(await run(false), /0 collection\(s\) would be rebuilt/);

  const updatedBard = await readFile(snapshot(bardFile), 'utf8');
  changeDrawerSources = true;
  msqGilIncrease = 1;
  const rewardReview = await run(false);
  assert.match(rewardReview, /1 collection\(s\) would be rebuilt/);
  assert.match(rewardReview, new RegExp(`Changed row ${changedMsqRow}: rewards:`));
  assert.match(rewardReview, new RegExp(`Row ${changedMsqRow} .*Item rewards; Quest start; Aether Currents`));
  assert.match(await run(true), /1 collection\(s\) rebuilt/);
  const updatedMsq = JSON.parse(await readFile(snapshot(msqPatch.filename), 'utf8'));
  assert.equal(updatedMsq.quests[0].rewards.gil, byId.get(changedMsqRow)!.rewards.gil + 1);
  assert.equal(await readFile(snapshot(bardFile), 'utf8'), updatedBard);
  assert.equal(await readFile(snapshot(arrFile), 'utf8'), arr);
  assert.equal(await readFile(snapshot('details.json'), 'utf8'), drawer);
  const followingReview = await run(false);
  assert.match(followingReview, /0 collection\(s\) would be rebuilt/);
  assert.match(followingReview, new RegExp(`Row ${changedMsqRow} .*Item rewards; Quest start; Aether Currents`));
});
