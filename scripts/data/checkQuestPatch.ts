import { isDeepStrictEqual } from 'node:util';
import { arrQuestGraph } from './arrQuestGraph.js';
import { arrCollectionFile, buildArrCollection } from './fetchArrCollection.js';
import { questCollections } from './fetchQuestCollection.js';
import { readQuestData, type QuestPins } from './xivapiQuest.js';
import { changedQuestDetailGroups, diffQuestCatalog, fetchQuestCatalog } from './questCatalogDiff.js';
import { fetchQuestCurrents } from './questCurrentDiff.js';
import { msqCollections } from './fetchMsqCollection.js';

const collections = [
  ...questCollections,
  { filename: arrCollectionFile, build: buildArrCollection, rowIds: arrQuestGraph.map(([rowId]) => rowId) },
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
  const detailSnapshot = await readQuestData<{
    sources: {
      aetherCurrents: QuestPins;
      currencyAndReputation: QuestPins;
      reviewedDetails: { defaultPins: QuestPins; overrides: { pins: QuestPins; collectionIds: string[] }[] };
    };
    byRowId: Record<string, unknown>;
  }>('details.json');
  const { defaultPins, overrides } = detailSnapshot.sources.reviewedDetails;
  const detailPinsByCollection = new Map(overrides.flatMap(({ pins, collectionIds }) =>
    collectionIds.map((id) => [id, pins] as const),
  ));
  const currentPins = detailSnapshot.sources.aetherCurrents;
  const sameCurrentPins = currentPins.version === pins.version && currentPins.schema === pins.schema &&
    currentPins.language === pins.language;
  const targetCurrentRequest = fetchQuestCurrents(pins);
  const [targetCatalog, currencyCatalog, targetCurrents, previousCurrents] = await Promise.all([
    loadCatalog(pins), loadCatalog(detailSnapshot.sources.currencyAndReputation), targetCurrentRequest,
    sameCurrentPins ? targetCurrentRequest : fetchQuestCurrents(currentPins),
    Promise.all(snapshots.flatMap(({ before }) => [
      loadCatalog(before.source), loadCatalog(detailPinsByCollection.get(before.id) ?? defaultPins),
    ])),
  ]);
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
  const detailWarnings: string[] = [];

  for (const { filename, build, rowIds, before } of snapshots) {
    const { version, schema, language } = before.source;
    const baseline = JSON.stringify([version, schema, language]);
    const baselineCatalog = await loadCatalog(before.source);
    if (!reportedBaselines.has(baseline)) {
      report.push(`Quest catalog (${version}, ${schema}):`);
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
    const reviewedCatalog = await loadCatalog(detailPinsByCollection.get(before.id) ?? defaultPins);
    for (const rowId of rowIds) {
      const previous = reviewedCatalog.get(rowId);
      const target = targetCatalog.get(rowId);
      const groups = previous && target
        ? changedQuestDetailGroups(previous, target, currencyCatalog.get(rowId))
        : [];
      if (previous && target && (previous.prerequisiteJoin !== target.prerequisiteJoin ||
          !isDeepStrictEqual(previous.prerequisites, target.prerequisites))) {
        groups.push('Prerequisites');
      }
      const oldCurrents = previousCurrents.get(rowId) ?? [];
      const newCurrents = targetCurrents.get(rowId) ?? [];
      if (!isDeepStrictEqual(oldCurrents, newCurrents)) {
        groups.push(`Aether Currents: ${oldCurrents.join(', ') || 'none'} -> ${newCurrents.join(', ') || 'none'}`);
      }
      if (!detailSnapshot.byRowId[rowId]) groups.push('Missing reviewed drawer entry');
      if (!previous && target) groups.push('Missing baseline source');
      if (previous && !target) groups.push('Quest source removed');
      if (groups.length) detailWarnings.push(`  Row ${rowId} (${before.title}): ${groups.join('; ')}`);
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

  report.push('Quest drawer source review:', ...(
    detailWarnings.length ? detailWarnings : ['  No tracked drawer source changes.']
  ));
  if (detailWarnings.length) report.push('  Review these sources before updating details.json.');
  return { updates, report, baselines: snapshots.map(({ before }) => before), detailSnapshot };
}
