import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { planQuestPatch } from './checkQuestPatch.js';
import { resolveQuestPins, writeJsonAtomically, writeQuestData, type QuestPins } from './xivapiQuest.js';

const reviewFile = new URL('../../quest-patch-review.local', import.meta.url);

async function readReview() {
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
    !('schema' in saved) || typeof saved.schema !== 'string' || !saved.schema.trim() ||
    !('fingerprint' in saved) || typeof saved.fingerprint !== 'string'
  ) {
    throw new Error('No valid patch review found. Run npm run data -- patch:check first.');
  }
  return { pins: { version: saved.version, schema: saved.schema, language: 'en' }, fingerprint: saved.fingerprint };
}

export async function runQuestPatch(apply: boolean, explicitPins?: QuestPins) {
  const review = apply ? await readReview() : undefined;
  const pins = explicitPins ?? review?.pins ?? await resolveQuestPins();
  if (review && (pins.version !== review.pins.version || pins.schema !== review.pins.schema)) {
    throw new Error('Patch pins differ from the saved review. Run patch:check with those pins first.');
  }

  const plan = await planQuestPatch(pins);
  const fingerprint = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  if (review) {
    if (fingerprint !== review.fingerprint) {
      throw new Error('The rebuild plan changed since the last review. Run patch:check again before applying.');
    }
    for (const { filename, data } of plan.updates) await writeQuestData(filename, data);
  } else {
    await writeJsonAtomically(reviewFile, { ...pins, fingerprint });
  }
  return [
    `XIVAPI version ${pins.version}, schema ${pins.schema}`,
    ...plan.report,
    `${plan.updates.length} collection(s) ${apply ? 'rebuilt' : 'would be rebuilt'}.`,
  ].join('\n');
}
