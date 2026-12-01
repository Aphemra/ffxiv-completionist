import { isDeepStrictEqual } from 'node:util';
import { requestQuestData, type QuestPins } from './xivapiQuest.js';

interface QuestCatalogRow {
  prerequisites: number[];
  prerequisiteJoin: number;
}

export async function fetchQuestCatalog(pins: QuestPins) {
  const catalog = new Map<number, QuestCatalogRow>();
  let after: number | undefined;

  while (true) {
    const page = await requestQuestData('', pins, {
      fields: 'Name,PreviousQuest@as(raw),PreviousQuestJoin',
      limit: '500',
      ...(after === undefined ? {} : { after: String(after) }),
    });
    if (!('rows' in page) || !Array.isArray(page.rows)) {
      throw new Error('XIVAPI returned an invalid quest catalog page.');
    }
    if (page.rows.length === 0) {
      if (!catalog.size) throw new Error('XIVAPI returned an empty quest catalog.');
      return catalog;
    }

    for (const row of page.rows) {
      if (!Number.isSafeInteger(row?.row_id) || row.row_id < 0 ||
          (after !== undefined && row.row_id <= after) || typeof row.fields?.Name !== 'string') {
        throw new Error('XIVAPI returned an invalid or out-of-order quest catalog row.');
      }
      after = row.row_id;
      const name = row.fields.Name.trim();
      if (!name) continue;
      const previous: unknown = row.fields['PreviousQuest@as(raw)'];
      const prerequisiteJoin: unknown = row.fields.PreviousQuestJoin;
      if (!Array.isArray(previous) || previous.some((id) => !Number.isSafeInteger(id) || id < 0) ||
          typeof prerequisiteJoin !== 'number' || !Number.isSafeInteger(prerequisiteJoin)) {
        throw new Error(`Invalid prerequisite links for quest row ${row.row_id}.`);
      }
      const prerequisites = [...new Set<number>(previous)].filter((id) => id > 0).sort((a, b) => a - b);
      catalog.set(row.row_id, { prerequisites, prerequisiteJoin });
    }
  }
}

export function diffQuestCatalog(
  before: ReadonlyMap<number, QuestCatalogRow>,
  after: ReadonlyMap<number, QuestCatalogRow>,
  describeImpact: (rowId: number, kind: 'added' | 'removed' | 'relinked') => string,
) {
  const added: string[] = [];
  const removed: string[] = [];
  const relinked: string[] = [];
  for (const [id, row] of after) {
    const previous = before.get(id);
    if (!previous) {
      added.push(`  Added row ${id}${describeImpact(id, 'added')}`);
    } else if (!isDeepStrictEqual(previous, row)) {
      const describe = ({ prerequisites, prerequisiteJoin }: QuestCatalogRow) =>
        `[${prerequisites.join(', ')}] (join ${prerequisiteJoin})`;
      relinked.push(`  Relinked row ${id}: ${describe(previous)} -> ${describe(row)}${describeImpact(id, 'relinked')}`);
    }
  }
  for (const id of before.keys()) {
    if (!after.has(id)) removed.push(`  Removed row ${id}${describeImpact(id, 'removed')}`);
  }
  return [
    `  ${added.length} added, ${removed.length} removed, ${relinked.length} relinked.`,
    ...added, ...removed, ...relinked,
  ].join('\n');
}
