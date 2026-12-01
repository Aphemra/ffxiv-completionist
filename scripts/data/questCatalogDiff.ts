import { isDeepStrictEqual } from 'node:util';
import { requestQuestData, type QuestPins } from './xivapiQuest.js';

interface QuestCatalogRow {
  prerequisites: number[];
  prerequisiteJoin: number;
  details: Record<string, unknown[]>;
}

const detailFields = {
  'Item rewards': [
    'Reward[].Name', 'Reward[].ItemAction.Action@as(raw)', 'Reward[].ItemAction.Data',
    'ItemCountReward', 'RewardStain[].Name', 'OptionalItemReward[].Name',
    'OptionalItemReward[].ItemAction.Action@as(raw)', 'OptionalItemReward[].ItemAction.Data',
    'OptionalItemCountReward', 'OptionalItemIsHQReward', 'OptionalItemStainReward[].Name',
  ],
  'Currency and reputation': ['CurrencyReward.Name', 'CurrencyRewardCount', 'ReputationReward', 'BeastTribe.Name'],
  'Direct unlocks': ['ActionReward.Name', 'EmoteReward.Name', 'GeneralActionReward[].Name', 'ClassJobUnlock.NameEnglish', 'SystemReward'],
  'Quest start': [
    'IssuerStart.Singular', 'PlaceName.Name', 'IssuerLocation.X', 'IssuerLocation.Y', 'IssuerLocation.Z',
    'IssuerLocation.Map.SizeFactor', 'IssuerLocation.Map.OffsetX', 'IssuerLocation.Map.OffsetY',
    'IssuerLocation.Map.PlaceName.Name', 'IssuerLocation.Territory.PlaceName.Name',
  ],
  'Class/job requirements': ['ClassJobRequired@as(raw)', 'ClassJobLevel', 'ClassJobCategory0@as(raw)', 'ClassJobCategory1@as(raw)'],
  'Duty references': ['InstanceContent@as(raw)', 'InstanceContentUnlock@as(raw)',
    ...['Name', 'ClassJobLevelRequired', 'ClassJobLevelSync', 'ItemLevelRequired', 'QueueMaxPlayers']
      .flatMap((field) => [`InstanceContent[].ContentFinderCondition.${field}`, `InstanceContentUnlock.ContentFinderCondition.${field}`]),
  ],
};

function rootField(field: string) {
  return field.split('.')[0].replace('[]', '');
}

export function changedQuestDetailGroups(before: QuestCatalogRow, after: QuestCatalogRow, currencyBefore = before) {
  return Object.keys(detailFields).filter((group) => {
    const baseline = group === 'Currency and reputation' ? currencyBefore : before;
    return !isDeepStrictEqual(baseline.details[group], after.details[group]);
  });
}

export async function fetchQuestCatalog(pins: QuestPins) {
  const catalog = new Map<number, QuestCatalogRow>();
  let after: number | undefined;

  while (true) {
    const page = await requestQuestData('', pins, {
      fields: ['Name', 'PreviousQuest@as(raw)', 'PreviousQuestJoin', ...Object.values(detailFields).flat()].join(','),
      // Nested item, location, and duty fields count toward XIVAPI's row budget.
      limit: '100',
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
      const details = Object.fromEntries(Object.entries(detailFields).map(([group, fields]) => [
        group, [...new Set(fields.map(rootField))].map((field) => row.fields[field] ?? null),
      ]));
      catalog.set(row.row_id, { prerequisites, prerequisiteJoin, details });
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
    } else if (previous.prerequisiteJoin !== row.prerequisiteJoin ||
        !isDeepStrictEqual(previous.prerequisites, row.prerequisites)) {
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
