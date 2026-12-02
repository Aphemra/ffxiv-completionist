// Home World assignments from https://na.finalfantasyxiv.com/lodestone/worldstatus/
export const dataCentersByRegion = {
  'North America': {
    Aether: ['Adamantoise', 'Cactuar', 'Faerie', 'Gilgamesh', 'Jenova', 'Midgardsormr', 'Sargatanas', 'Siren'],
    Crystal: ['Balmung', 'Brynhildr', 'Coeurl', 'Diabolos', 'Goblin', 'Malboro', 'Mateus', 'Zalera'],
    Dynamis: ['Cuchulainn', 'Golem', 'Halicarnassus', 'Kraken', 'Maduin', 'Marilith', 'Rafflesia', 'Seraph'],
    Primal: ['Behemoth', 'Excalibur', 'Exodus', 'Famfrit', 'Hyperion', 'Lamia', 'Leviathan', 'Ultros'],
  },
  Europe: {
    Chaos: ['Cerberus', 'Louisoix', 'Moogle', 'Omega', 'Phantom', 'Ragnarok', 'Sagittarius', 'Spriggan'],
    Light: ['Alpha', 'Lich', 'Odin', 'Phoenix', 'Raiden', 'Shiva', 'Twintania', 'Zodiark'],
  },
  Oceania: {
    Materia: ['Bismarck', 'Ravana', 'Sephirot', 'Sophia', 'Zurvan'],
  },
  Japan: {
    Elemental: ['Aegis', 'Atomos', 'Carbuncle', 'Garuda', 'Gungnir', 'Kujata', 'Tonberry', 'Typhon'],
    Gaia: ['Alexander', 'Bahamut', 'Durandal', 'Fenrir', 'Ifrit', 'Ridill', 'Tiamat', 'Ultima'],
    Mana: ['Anima', 'Asura', 'Chocobo', 'Hades', 'Ixion', 'Masamune', 'Pandaemonium', 'Titan'],
    Meteor: ['Belias', 'Mandragora', 'Ramuh', 'Shinryu', 'Unicorn', 'Valefor', 'Yojimbo', 'Zeromus'],
  },
};

const worldsByDataCenter = new Map(Object.values(dataCentersByRegion).flatMap((region) => Object.entries(region)));

export function worldsForDataCenter(dataCenter: string): readonly string[] {
  return worldsByDataCenter.get(dataCenter) ?? [];
}

export function normalizeHomeWorld(dataCenter: string, world: string) {
  const center = [...worldsByDataCenter.keys()].find((name) => name.toLowerCase() === dataCenter.trim().toLowerCase()) ?? '';
  const home = worldsForDataCenter(center).find((name) => name.toLowerCase() === world.trim().toLowerCase()) ?? '';
  return { dataCenter: center, world: home };
}
