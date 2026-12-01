import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import type { runQuestPatch } from '../questPatchReview.js';

interface QuestRow {
  rowId: number;
  name: string;
  level: number;
  nextRowIds?: number[];
  startingCities?: string[];
}

const root = new URL('../../../', import.meta.url);
const bardFile = 'bard-job-quests.json';
const arrFile = 'arr-2.0-msq.json';
const target = { version: 'test-patch', schema: 'test-schema', language: 'en' };

async function readBundledCollection(filename: string) {
  return readFile(new URL(`src/data/${filename}`, root), 'utf8');
}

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

test('a reviewed Bard rebuild survives an incomplete ARR batch and retries safely', async (t) => {
  // Isolate snapshot and review writes from the working tree.
  const prefix = fileURLToPath(new URL('node_modules/quest-patch-test-', root));
  const directory = await mkdtemp(prefix);
  assert.equal(dirname(directory), dirname(prefix));
  const sandbox = pathToFileURL(`${directory}/`);
  t.after(() => rm(sandbox, { recursive: true, force: true }));

  await mkdir(new URL('scripts/data/', sandbox), { recursive: true });
  for (const filename of ['checkQuestPatch', 'questPatchReview', 'questCatalogDiff', 'xivapiQuest',
    'fetchArrCollection', 'fetchBardCollection', 'arrQuestGraph']) {
    await cp(new URL(`scripts/data/${filename}.ts`, root), new URL(`scripts/data/${filename}.ts`, sandbox));
  }
  await writeFile(new URL('package.json', sandbox), '{"type":"module"}');
  await mkdir(new URL('src/data/', sandbox), { recursive: true });

  const bard = await readBundledCollection(bardFile);
  const arr = await readBundledCollection(arrFile);
  const snapshot = (file: string) => new URL(`src/data/${file}`, sandbox);
  await writeFile(snapshot(bardFile), bard);
  await writeFile(snapshot(arrFile), arr);
  const quests = [bard, arr]
    .flatMap((json) => (JSON.parse(json) as { quests: QuestRow[] }).quests)
    .sort((a, b) => a.rowId - b.rowId);
  const byId = new Map(quests.map((quest) => [quest.rowId, quest]));
  const changedRow = 66621;
  let levelIncrease = 1;
  let failArr = false;

  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const params = url.searchParams;
    const version = params.get('version') ?? target.version;
    const schema = params.get('schema') ?? target.schema;
    const ids = params.get('rows');
    const rows = ids === null
      ? quests.filter(({ rowId }) => rowId > Number(params.get('after'))).map((quest) => ({
        row_id: quest.rowId,
        fields: { Name: quest.name, 'PreviousQuest@as(raw)': [], PreviousQuestJoin: 1 },
      }))
      : ids.split(',').map(Number).map((id) => {
        const quest = byId.get(id);
        assert.ok(quest);
        const level = quest.level + (id === changedRow ? levelIncrease : 0);
        return { row_id: id, fields: { Name: quest.name, ClassJobLevel: [level] } };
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
});
