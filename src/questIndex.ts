export interface QuestListRow {
  rowId: number;
  name: string;
  level: number;
  rewards: { gil: number; experience: number };
  facets?: {
    expansion?: string;
    startingZone?: string;
    featureQuest?: boolean;
    repeatable?: boolean;
    seasonal?: boolean;
  };
  startingCities?: string[];
}

export interface CollectionSnapshot {
  id: string;
  title: string;
  quests: QuestListRow[];
  expansion?: string;
  patch?: string;
  series?: string;
  startingCities?: string[];
  questlines?: { id: string; title: string; rowIds: number[] }[];
}

export interface IndexedCollection extends CollectionSnapshot {
  category: string;
}

export function isQuestTrackable(quest: QuestListRow) {
  return quest.facets?.repeatable !== true;
}

export function isQuestCompleted(quest: QuestListRow, completed: ReadonlySet<number>) {
  return isQuestTrackable(quest) && completed.has(quest.rowId);
}

export function questCompletionCounts(quests: Iterable<QuestListRow>, completed: ReadonlySet<number>) {
  let total = 0;
  let done = 0;
  for (const quest of quests) {
    if (!isQuestTrackable(quest)) continue;
    total++;
    if (completed.has(quest.rowId)) done++;
  }
  return { done, total };
}

export function buildQuestIndex(collections: readonly IndexedCollection[]) {
  const questsById = new Map<number, QuestListRow>();
  const collectionsById = new Map<string, IndexedCollection>();
  const membershipsByRowId = new Map<number, { collectionId: string; questlineIds: string[] }[]>();
  const questlinesById = new Map<string, NonNullable<CollectionSnapshot['questlines']>[number] & { collectionId: string }>();

  for (const collection of collections) {
    if (collectionsById.has(collection.id)) throw new Error(`Duplicate collection ${collection.id}.`);
    collectionsById.set(collection.id, collection);
    const members = new Map<number, string[]>();
    for (const quest of collection.quests) {
      if (members.has(quest.rowId)) throw new Error(`Repeated row ${quest.rowId} in ${collection.id}.`);
      members.set(quest.rowId, []);
      if (!questsById.has(quest.rowId)) questsById.set(quest.rowId, quest);
    }
    for (const questline of collection.questlines ?? []) {
      if (questlinesById.has(questline.id)) throw new Error(`Duplicate questline ${questline.id}.`);
      questlinesById.set(questline.id, { ...questline, collectionId: collection.id });
      for (const rowId of questline.rowIds) {
        const memberships = members.get(rowId);
        if (!memberships) throw new Error(`Questline ${questline.id} references missing row ${rowId}.`);
        memberships.push(questline.id);
      }
    }
    for (const [rowId, questlineIds] of members) {
      const membership = { collectionId: collection.id, questlineIds };
      const existing = membershipsByRowId.get(rowId);
      if (existing) existing.push(membership);
      else membershipsByRowId.set(rowId, [membership]);
    }
  }

  return { questsById, collectionsById, questlinesById, membershipsByRowId };
}
