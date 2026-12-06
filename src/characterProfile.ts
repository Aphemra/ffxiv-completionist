import { isCollectionKey } from './collections/storage';

export const startingClasses = {
  Gridania: ['Archer', 'Conjurer', 'Lancer'],
  'Limsa Lominsa': ['Arcanist', 'Marauder'],
  "Ul'dah": ['Gladiator', 'Pugilist', 'Thaumaturge'],
} as const;

export type StartingCity = keyof typeof startingClasses;
export const grandCompanies = ['Order of the Twin Adder', 'Maelstrom', 'Immortal Flames'] as const;
export const profileKey = 'ffxiv-completionist:2:profile';

export interface CharacterProfile {
  characterName: string;
  startingCity: StartingCity | '';
  startingClass: string;
  initialGrandCompany: string;
  currentGrandCompany: string;
  dataCenter: string;
  world: string;
}

export const emptyProfile: CharacterProfile = {
  characterName: '', startingCity: '', startingClass: '', initialGrandCompany: '',
  currentGrandCompany: '', dataCenter: '', world: '',
};

export interface ProfileSave {
  format: 'ffxiv-completionist:2';
  profile: CharacterProfile;
  completed: number[];
  collected?: string[];
  notes: Record<string, string>;
}

export function isStartingCity(value: string): value is StartingCity {
  return Object.hasOwn(startingClasses, value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseProfile(value: unknown): CharacterProfile {
  if (!isRecord(value)) throw new Error('Invalid character profile.');
  const fields = { ...emptyProfile };
  for (const key of Object.keys(fields) as (keyof CharacterProfile)[]) {
    const field = value[key];
    if (typeof field !== 'string' || field.length > 80) throw new Error('Invalid character profile field.');
    Object.assign(fields, { [key]: field.trim() });
  }
  if ((fields.startingCity && !isStartingCity(fields.startingCity))
    || (fields.startingClass && (!fields.startingCity
      || !startingClasses[fields.startingCity].some((option) => option === fields.startingClass)))
    || [fields.initialGrandCompany, fields.currentGrandCompany].some((company) =>
      company && !grandCompanies.some((option) => option === company))) {
    throw new Error('Invalid starting route or Grand Company.');
  }
  return fields;
}

export function parseSave(source: string): ProfileSave {
  const value: unknown = JSON.parse(source);
  if (!isRecord(value) || value.format !== 'ffxiv-completionist:2'
    || !Array.isArray(value.completed) || !value.completed.every((id) => Number.isSafeInteger(id) && id > 0)
    || (value.collected !== undefined && (!Array.isArray(value.collected) || !value.collected.every(isCollectionKey)))
    || !isRecord(value.notes) || !Object.entries(value.notes).every(([id, note]) =>
      Number.isSafeInteger(Number(id)) && Number(id) > 0 && String(Number(id)) === id && typeof note === 'string')) {
    throw new Error('Choose a valid 2.0 save file.');
  }
  return {
    format: value.format,
    profile: parseProfile(value.profile),
    completed: [...new Set<number>(value.completed)],
    ...(Array.isArray(value.collected) && { collected: [...new Set<string>(value.collected)] }),
    notes: value.notes as Record<string, string>,
  };
}

export function loadProfile(): CharacterProfile {
  if (typeof window === 'undefined') return emptyProfile;
  try {
    const saved = window.localStorage.getItem(profileKey);
    return saved ? parseProfile(JSON.parse(saved)) : emptyProfile;
  } catch {
    return emptyProfile;
  }
}
