import { isDeepStrictEqual } from 'node:util';
import { arrQuestGraph } from './arrQuestGraph.js';
import { buildArrCollection } from './fetchArrCollection.js';
import { bardQuestRowIds, buildBardCollection } from './fetchBardCollection.js';
import { readQuestData, type QuestPins } from './xivapiQuest.js';
import { diffQuestCatalog, fetchQuestCatalog } from './questCatalogDiff.js';
import { msqCollections } from './fetchMsqCollection.js';

const collections = [
  { filename: 'bard-job-quests.json', build: buildBardCollection, rowIds: bardQuestRowIds },
  { filename: 'arr-2.0-msq.json', build: buildArrCollection, rowIds: arrQuestGraph.map(([rowId]) => rowId) },
  ...msqCollections,
];

export async function planQuestPatch(pins: QuestPins) {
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
  const snapshots = await Promise.all(collections.map(async ({ filename, build, rowIds }) => ({
    filename, build, rowIds, before: await readQuestData<Awaited<ReturnType<typeof build>>>(filename),
  })));
  const targetCatalog = await loadCatalog(pins);
  const owners = new Map<number, Set<string>>();
  const dependentOwners = new Map<number, Set<string>>();
  for (const { before } of snapshots) {
    for (const { rowId } of before.quests) {
      if (!owners.has(rowId)) owners.set(rowId, new Set());
      owners.get(rowId)!.add(before.title);
      for (const prerequisite of targetCatalog.get(rowId)?.prerequisites ?? []) {
        if (!dependentOwners.has(prerequisite)) dependentOwners.set(prerequisite, new Set());
        dependentOwners.get(prerequisite)!.add(before.title);
      }
    }
  }
  const reportedBaselines = new Set<string>();

  for (const { filename, build, rowIds, before } of snapshots) {
    const { version, schema, language } = before.source;
    const baseline = JSON.stringify([version, schema, language]);
    if (!reportedBaselines.has(baseline)) {
      report.push(`Quest catalog (${version}, ${schema}):`);
      const baselineCatalog = await loadCatalog(before.source);
      report.push(diffQuestCatalog(baselineCatalog, targetCatalog, (rowId, kind) => {
        const tracked = owners.get(rowId);
        if (tracked?.size) {
          const label = kind === 'added' ? 'already tracked in' : 'review';
          return ` — ${label}: ${[...tracked].join(', ')}`;
        }
        if (kind !== 'added') return '';
        const candidates = new Set(dependentOwners.get(rowId));
        for (const prerequisite of targetCatalog.get(rowId)?.prerequisites ?? []) {
          for (const title of owners.get(prerequisite) ?? []) candidates.add(title);
        }
        return candidates.size
          ? ` — possible placement: ${[...candidates].join(', ')} (review required)`
          : ' — unassigned (review required)';
      }));
      reportedBaselines.add(baseline);
    }
    const missing = rowIds.filter((rowId) => !targetCatalog.has(rowId));
    if (missing.length) {
      report.push(`${before.title}: rebuild blocked by missing rows ${missing.join(', ')}. Review the collection definition.`);
      continue;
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
          .map(([key, value]) => ({ key, value, previousValue: previous[key as keyof typeof previous] }))
          .filter(({ value, previousValue }) => !isDeepStrictEqual(value, previousValue))
          .map(({ key, value, previousValue }) =>
            `${key}: ${JSON.stringify(previousValue) ?? 'missing'} -> ${JSON.stringify(value)}`,
          );
        report.push(`  Changed row ${quest.rowId}: ${fields.join(', ')}`);
      }
    }
    for (const { rowId, name } of removed) report.push(`  Removed row ${rowId}: ${name}`);
    if (orderChanged) report.push('  Quest order or membership changed.');
    if (metadataChanged) report.push('  Collection metadata changed.');
    updates.push({ filename, data: after });
  }

  return { updates, report, baselines: snapshots.map(({ before }) => before) };
}
