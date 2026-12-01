import { readFile } from 'node:fs/promises';
import { checkQuestPatch } from './checkQuestPatch.js';
import { resolveQuestPins, writeJsonAtomically, type QuestPins } from './xivapiQuest.js';

const reviewFile = new URL('../../quest-patch-review.local', import.meta.url);

async function readReviewedPins(): Promise<QuestPins> {
  let saved: unknown;
  try {
    saved = JSON.parse(await readFile(reviewFile, 'utf8'));
  } catch (error) {
    if (!(error instanceof SyntaxError) &&
        !(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
  }
  if (
    typeof saved !== 'object' || saved === null ||
    !('version' in saved) || typeof saved.version !== 'string' || !saved.version.trim() ||
    !('schema' in saved) || typeof saved.schema !== 'string' || !saved.schema.trim()
  ) {
    throw new Error('No valid patch review found. Run npm run data -- patch:check first.');
  }
  return { version: saved.version, schema: saved.schema, language: 'en' };
}

export async function runQuestPatch(apply: boolean, explicitPins?: QuestPins) {
  const pins = explicitPins ?? await (apply ? readReviewedPins() : resolveQuestPins());
  const report = await checkQuestPatch(pins, apply);
  if (!apply) await writeJsonAtomically(reviewFile, pins);
  return `XIVAPI version ${pins.version}, schema ${pins.schema}\n${report}`;
}
