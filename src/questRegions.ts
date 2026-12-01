const groups: Record<string, string[]> = {
  'La Noscea': ['Limsa Lominsa Lower Decks', 'Limsa Lominsa Upper Decks', 'Lower La Noscea', 'Middle La Noscea', 'Upper La Noscea', 'Eastern La Noscea', 'Western La Noscea', 'Outer La Noscea', 'Mist', 'Wolves\' Den Pier', 'Unnamed Island', 'Dutiful Sisters of the Edelweiss'],
  'The Black Shroud': ['New Gridania', 'Old Gridania', 'Central Shroud', 'East Shroud', 'North Shroud', 'South Shroud', 'The Lavender Beds', 'Lotus Stand', 'Seat of the First Bow'],
  Thanalan: ["Ul'dah - Steps of Nald", "Ul'dah - Steps of Thal", 'Central Thanalan', 'Eastern Thanalan', 'Western Thanalan', 'Southern Thanalan', 'Northern Thanalan', 'The Goblet', 'The Gold Saucer', 'The Waking Sands', "Frondale's Home for Friendless Foundlings", 'Heart of the Sworn', 'Ruby Bazaar Offices'],
  'Coerthas and Ishgard': ['Coerthas Central Highlands', 'Coerthas Western Highlands', 'Foundation', 'The Pillars', 'The Firmament', 'Fortemps Manor', 'Intercessory', "Estinien's Chambers", "Saint Endalim's Scholasticate", 'The Parrock'],
  Dravania: ['The Dravanian Forelands', 'The Dravanian Hinterlands', 'The Churning Mists', 'Idyllshire', "Matoya's Cave"],
  Abalathia: ['The Sea of Clouds', 'Azys Lla'],
  'Mor Dhona': ['Mor Dhona', 'The Rising Stones'],
  'Gyr Abania': ["Rhalgr's Reach", 'The Fringes', 'The Peaks', 'The Lochs'],
  Othard: ['The Ruby Sea', 'Yanxia', 'The Azim Steppe', 'The Doman Enclave', 'The House of the Fierce', 'The Nethergate'],
  Bozja: ['Bozjan Southern Front', 'Gangos', 'Zadnor'],
  Hingashi: ['Kugane', 'Kienkan'],
  Norvrandt: ['Amh Araeng', 'Eulmore', 'Il Mheg', 'Kholusia', 'Lakeland', 'The Crystarium', 'The Rak’tika Greatwood', "The Rak'tika Greatwood", 'The Tempest', 'The Ocular', 'The Empty', 'The Copied Factory', "The Puppets' Bunker", "Anogg's Lair"],
  Sharlayan: ['Old Sharlayan', 'Labyrinthos', 'The Aitiascope'],
  Thavnair: ['Thavnair', 'Radz-at-Han', "Alzadaal's Legacy", 'Meghaduta Guest Chambers'],
  Garlemald: ['Garlemald', 'Lapis Manalis'],
  'The Moon': ['Mare Lamentorum', 'Sinus Ardorum', 'The Red Moon'],
  'The World Unsundered': ['Elpis', 'The Gates of Pandæmonium'],
  'The Thirteenth': ['The Fell Court of Troia', "Zero's Domain"],
  'Outer Space': ['Ultima Thule', 'Phaenna', 'Oizys', 'Auxesia'],
  Tural: ['Tuliyollal', "Kozama'uka", 'Urqopacha', 'Shaaloani', "Yak T'el", 'Heritage Found', 'Solution Nine', 'Living Memory', 'Alexandria Crater', 'The Backroom', 'Greenroom', 'Treno', 'Yuweyawata', 'Sunperch'],
  'Occult Crescent': ['North Horn', 'South Horn', 'Phantom Village'],
};

const regionsByZone = new Map(Object.entries(groups).flatMap(([region, zones]) =>
  zones.map((zone) => [zone, region] as const),
));

export function questStartingRegion(zone: string) {
  return zone ? regionsByZone.get(zone) ?? 'Other areas and interiors' : '';
}
