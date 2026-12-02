import type { CharacterProfile } from './characterProfile.js';
import type { IndexedCollection } from './questIndex.js';

export type QuestProfile = Pick<CharacterProfile, 'startingCity' | 'startingClass' | 'initialGrandCompany'>;

export function questProfileKey(profile?: QuestProfile) {
  return profile ? JSON.stringify([profile.startingCity, profile.startingClass, profile.initialGrandCompany]) : '';
}

// Each starting class has a character-creation branch and a guild-joining branch.
const classRoutes = [
  ['Arcanist', [65989, 65992], [65988, 65990, 65993]],
  ['Archer', [65557, 65603], [65667, 65755, 65670]],
  ['Conjurer', [65558, 65627], [65669, 65747, 65683]],
  ['Gladiator', [65789, 65797], [65821, 65822, 65824]],
  ['Lancer', [65559, 65571], [65668, 65754, 65679]],
  ['Marauder', [65847, 65850], [65846, 65848, 65851]],
  ['Pugilist', [66069, 66091], [66068, 66089, 66234]],
  ['Thaumaturge', [65881, 65884], [65880, 65882, 65885]],
] as const;

const classRequirements = new Map<number, { name: string; starter: boolean }>();
for (const [name, starterRows, guildRows] of classRoutes) {
  for (const id of starterRows) classRequirements.set(id, { name, starter: true });
  for (const id of guildRows) classRequirements.set(id, { name, starter: false });
}

const companyRequirements = new Map([
  [66216, 'Order of the Twin Adder'], [66219, 'Order of the Twin Adder'],
  [66217, 'Maelstrom'], [66220, 'Maelstrom'],
  [66218, 'Immortal Flames'], [66221, 'Immortal Flames'],
]);

export function scopeStartingRoute(collection: IndexedCollection, profile: QuestProfile): IndexedCollection {
  const { startingCity, startingClass, initialGrandCompany } = profile;
  if (collection.category !== 'msq' && collection.category !== 'classes') return collection;

  const quests = collection.quests.filter(({ rowId, startingCities }) => {
    if (startingCity && startingCities?.length && !startingCities.includes(startingCity)) return false;
    const company = companyRequirements.get(rowId);
    if (company && company !== initialGrandCompany) return false;
    const classRule = classRequirements.get(rowId);
    return !classRule || Boolean(startingClass && (startingClass === classRule.name) === classRule.starter);
  });
  if (quests.length === collection.quests.length) return collection;
  const rowIds = new Set(quests.map(({ rowId }) => rowId));
  const questlines = collection.questlines?.map((line) => ({
    ...line, rowIds: line.rowIds.filter((id) => rowIds.has(id)),
  })).filter((line) => line.rowIds.length > 0);

  return { ...collection, quests, questlines, startingCities: startingCity && collection.startingCities ? [startingCity] : collection.startingCities };
}
