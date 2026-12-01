import { isDeepStrictEqual } from 'node:util';
import { buildArrCollection } from './fetchArrCollection.js';
import { buildBardCollection } from './fetchBardCollection.js';
import { readQuestData, writeQuestData, type QuestPins } from './xivapiQuest.js';
import { diffQuestCatalog, fetchQuestCatalog } from './questCatalogDiff.js';

const collections = [
  { filename: 'bard-job-quests.json', build: buildBardCollection },
  { filename: 'arr-2.0-msq.json', build: buildArrCollection },
];

export async function checkQuestPatch(pins: QuestPins, apply: boolean) {
  const updates = [];
  const report = [];
  const catalogRequests = new Map<string, ReturnType<typeof fetchQuestCatalog>>();
  const loadCatalog = (source: QuestPins) => {
    const { version, schema, language } = source;
    const key = JSON.stringify([version, schema, language]);
    const existing = catalogRequests.get(key);
    if (existing) return existing;
    const pending = fetchQuestCatalog({ version, schema, language });
    catalogRequests.set(key, pending);
    return pending;
  };
  const targetCatalog = apply ? undefined : await loadCatalog(pins);
  const reportedBaselines = new Set<string>();

  for (const { filename, build } of collections) {
    const before = await readQuestData<Awaited<ReturnType<typeof build>>>(filename);
    if (targetCatalog) {
      const { version, schema, language } = before.source;
      const baseline = JSON.stringify([version, schema, language]);
      if (!reportedBaselines.has(baseline)) {
        report.push(`Quest catalog (${version}, ${schema}):`);
        report.push(diffQuestCatalog(await loadCatalog(before.source), targetCatalog));
        reportedBaselines.add(baseline);
      }
      const missing = before.quests.filter(({ rowId }) => !targetCatalog.has(rowId));
      if (missing.length) {
        report.push(`${before.title}: review required for missing rows ${missing.map(({ rowId }) => rowId).join(', ')}.`);
        continue;
      }
    }
    const after = await build(pins);
    const { source: previousSource, quests: previousQuests, ...previousMetadata } = before;
    const { source: nextSource, quests: nextQuests, ...nextMetadata } = after;
    const previousRows = new Map(previousQuests.map((quest) => [quest.rowId, quest]));
    const nextRows = new Map(nextQuests.map((quest) => [quest.rowId, quest]));
    const changed = nextQuests.filter((quest) => !isDeepStrictEqual(quest, previousRows.get(quest.rowId)));
    const removed = previousQuests.filter((quest) => !nextRows.has(quest.rowId));
    const orderChanged = previousQuests.map(({ rowId }) => rowId).join() !==
      nextQuests.map(({ rowId }) => rowId).join();
    const metadataChanged = !isDeepStrictEqual(previousMetadata, nextMetadata);

    report.push(`${after.title}: ${previousSource.version} → ${nextSource.version}`);
    if (!changed.length && !removed.length && !orderChanged && !metadataChanged) {
      report.push('  Unchanged.');
      continue;
    }

    for (const quest of changed) {
      const previous = previousRows.get(quest.rowId);
      if (!previous) {
        report.push(`  Added row ${quest.rowId}: ${quest.name} (level ${quest.level})`);
      } else {
        const fields = Object.entries(quest)
          .filter(([key, value]) => !isDeepStrictEqual(value, previous[key as keyof typeof previous]))
          .map(([key]) => key);
        report.push(`  Changed row ${quest.rowId}: ${fields.join(', ')}`);
      }
    }
    for (const { rowId, name } of removed) report.push(`  Removed row ${rowId}: ${name}`);
    if (orderChanged) report.push('  Quest order or membership changed.');
    if (metadataChanged) report.push('  Collection metadata changed.');
    updates.push({ filename, data: after });
  }

  if (apply) {
    for (const { filename, data } of updates) await writeQuestData(filename, data);
  }
  report.push(`${updates.length} collection(s) ${apply ? 'rebuilt' : 'would be rebuilt'}.`);
  return report.join('\n');
}
