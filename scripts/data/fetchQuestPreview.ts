import { normalizeQuest, requestQuestData, writeQuestData } from './xivapiQuest.js';

const pins = {
  version: 'a72e645591e5bf8b',
  schema: 'exdschema@2:rev:e773c41a90aed788cf4c1c48469fa85618ef01fb',
  language: 'en',
};

const rowId = 65564;

export async function fetchQuestPreview() {
  const row = await requestQuestData(`/${rowId}`, pins);
  const { name, level } = normalizeQuest(row, rowId);
  const quest = { name, level, source: { provider: 'xivapi', sheet: 'Quest', rowId, ...pins } };

  await writeQuestData('quest-preview.json', quest);
  return quest;
}
