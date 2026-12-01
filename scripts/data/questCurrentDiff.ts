import { requestSheetData, type QuestPins } from './xivapiQuest.js';

export async function fetchQuestCurrents(pins: QuestPins) {
  const data = await requestSheetData('AetherCurrentCompFlgSet', '', pins, {
    limit: '200',
    fields: 'Territory.PlaceName.Name,AetherCurrents[].Quest@as(raw)',
  });
  if (!('rows' in data) || !Array.isArray(data.rows) || !data.rows.length || data.rows.length >= 200) {
    throw new Error('XIVAPI returned an incomplete Aether Current zone list.');
  }

  const grants = new Map<number, string[]>();
  for (const row of data.rows) {
    const zone: unknown = row?.fields?.Territory?.fields?.PlaceName?.fields?.Name;
    if (typeof zone !== 'string' || !zone.trim()) continue;
    const currents: unknown = row.fields.AetherCurrents;
    if (!Array.isArray(currents)) throw new Error(`Missing Aether Currents for ${zone}.`);
    for (const current of currents) {
      const questId: unknown = current?.fields?.['Quest@as(raw)'];
      if (questId === undefined || questId === 0) continue;
      if (typeof questId !== 'number' || !Number.isSafeInteger(questId) || questId < 1 ||
          !Number.isSafeInteger(current.row_id) || current.row_id < 1) {
        throw new Error(`Invalid quest-granted Aether Current in ${zone}.`);
      }
      const label = `${zone} (#${current.row_id})`;
      const previous = grants.get(questId);
      if (previous) previous.push(label);
      else grants.set(questId, [label]);
    }
  }
  if (!grants.size) throw new Error('XIVAPI returned no quest-granted Aether Currents.');
  for (const values of grants.values()) values.sort();
  return grants;
}
