import * as z from 'zod';

import {
  persistedProgressStateSchema,
  type PlayerProgress,
} from './playerProgressSchemas';

const SAVE_APPLICATION_ID = 'ffxiv-completionist';
const SAVE_FORMAT_VERSION = 1;

const saveExportSchema = z.strictObject({
  app: z.literal(SAVE_APPLICATION_ID),
  version: z.literal(SAVE_FORMAT_VERSION),
  exportedAt: z.iso.datetime(),
  data: persistedProgressStateSchema,
});

export type SaveExport = z.infer<typeof saveExportSchema>;

export type SaveImportMode = 'replace' | 'merge';

export function serializeProgress(profile: PlayerProgress): string {
  const save: SaveExport = saveExportSchema.parse({
    app: SAVE_APPLICATION_ID,
    version: SAVE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      profile,
    },
  });

  return JSON.stringify(save, null, 2);
}

export function deserializeProgress(rawData: string): PlayerProgress {
  let parsedData: unknown;

  try {
    parsedData = JSON.parse(rawData.trim());
  } catch {
    throw new Error('The supplied save data is not valid JSON.');
  }

  const result = saveExportSchema.safeParse(parsedData);

  if (!result.success) {
    const issue = result.error.issues[0];

    const path = issue?.path.map(String).join('.');

    throw new Error(
      `Invalid or unsupported save data.${path ? ` Field: ${path}.` : ''}`,
    );
  }

  const profile = result.data.data.profile;

  return {
    ...profile,
    completedQuestIds: [...new Set(profile.completedQuestIds)],
  };
}

export function mergeProgress(
  localProfile: PlayerProgress,
  importedProfile: PlayerProgress,
): PlayerProgress {
  const normalize = (value: string) => value.trim().toLowerCase();

  const localName = normalize(localProfile.characterName);
  const importedName = normalize(importedProfile.characterName);

  const localWorld = normalize(localProfile.world);
  const importedWorld = normalize(importedProfile.world);

  if (localName && importedName && localName !== importedName) {
    throw new Error('Cannot merge progress from different characters.');
  }

  if (localWorld && importedWorld && localWorld !== importedWorld) {
    throw new Error('Cannot merge profiles from different worlds.');
  }

  if (
    localProfile.startingCity &&
    importedProfile.startingCity &&
    localProfile.startingCity !== importedProfile.startingCity
  ) {
    throw new Error('Cannot merge profiles with different starting cities.');
  }

  if (
    localProfile.startingClassJob &&
    importedProfile.startingClassJob &&
    localProfile.startingClassJob !== importedProfile.startingClassJob
  ) {
    throw new Error('Cannot merge profiles with different starting classes.');
  }

  if (
    localProfile.initialGrandCompany &&
    importedProfile.initialGrandCompany &&
    localProfile.initialGrandCompany !== importedProfile.initialGrandCompany
  ) {
    throw new Error(
      'Cannot merge profiles with different initial Grand Companies.',
    );
  }

  return {
    ...localProfile,

    completedQuestIds: [
      ...new Set([
        ...localProfile.completedQuestIds,
        ...importedProfile.completedQuestIds,
      ]),
    ],

    questNotes: {
      ...importedProfile.questNotes,
      ...localProfile.questNotes,
    },

    updatedAt: new Date().toISOString(),
  };
}

export function downloadProgress(profile: PlayerProgress): void {
  const serialized = serializeProgress(profile);

  const blob = new Blob([serialized], {
    type: 'application/json',
  });

  const url = URL.createObjectURL(blob);

  const characterName =
    profile.characterName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-') || 'character';

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = `ffxiv-${characterName}-${timestamp}.json`;

  document.body.appendChild(anchor);

  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
