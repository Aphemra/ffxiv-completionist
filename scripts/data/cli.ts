import { argv, stderr, stdout } from 'node:process';
import { fetchQuestCollection } from './fetchQuestCollection.js';
import { arrCollectionFile, fetchArrCollection } from './fetchArrCollection.js';
import { fetchMsqCollection } from './fetchMsqCollection.js';
import { runQuestPatch } from './questPatchReview.js';

const help = `FFXIV Completionist data CLI

Usage: npm run data -- [command]

Commands:
  fetch:bard   Refresh the pinned Bard quest collection from XIVAPI.
  fetch:arr    Refresh the pinned A Realm Reborn 2.0 MSQ from XIVAPI.
  fetch:msq <patch>  Refresh one pinned MSQ collection.
  fetch:job <job>    Refresh one pinned job quest collection.
  fetch:role <role>  Refresh one pinned role quest collection, e.g. dawntrail-tank.
  fetch:class <class>  Refresh one pinned class quest collection.
  fetch:side <region>  Refresh one pinned regional side-quest collection.
  fetch:crafting <slug>   Refresh one crafting quest collection.
  fetch:gathering <slug>  Refresh one gathering quest collection.
  fetch:delivery <slug>   Refresh one delivery quest collection.
  fetch:relic <slug>      Refresh one relic quest collection.
  fetch:society <slug>    Refresh one allied society quest collection.
  fetch:side-story <slug> Refresh one side-story quest collection.
  collections:check [<version> <schema>]  Review all collectible sheets.
  collections:apply  Save the reviewed collection snapshot.
  images:check [category]   Compare pinned image bytes with the last local cache.
  images:cache [category]   Download missing or updated assets into the local cache.
  images:vendor [category]  Publish cached assets for direct use by the app.
  patch:check [<version> <schema>]  Review the latest or a specific XIVAPI snapshot.
  patch:apply [<version> <schema>]  Rebuild using reviewed or explicit pins.

Options:
  -h, --help  Show this help message.
`;

const args = argv.slice(2);

const [command, version, schema] = args;
const collectionCommands = new Map<string, Parameters<typeof fetchQuestCollection>[0]>([
  ['fetch:job', 'job'], ['fetch:role', 'role'], ['fetch:class', 'class'], ['fetch:side', 'side'],
  ['fetch:crafting', 'crafting'], ['fetch:gathering', 'gathering'], ['fetch:delivery', 'delivery'],
  ['fetch:relic', 'relic'], ['fetch:society', 'society'], ['fetch:side-story', 'side-story'],
]);
const collectionCategory = collectionCommands.get(command);

if (args.length === 0 || (args.length === 1 && ['-h', '--help'].includes(command))) {
  stdout.write(help);
} else if (command === 'collections:check' || command === 'collections:apply' || ['images:cache', 'images:check', 'images:vendor'].includes(command)) {
  try {
    const { runCollectionPatch, readCatalog } = await import('./collectionCatalog.js');
    if (command.startsWith('collections:')) {
      if (!(args.length === 1 || (command === 'collections:check' && args.length === 3))) throw new Error('See data --help for collection commands.');
      stdout.write(await runCollectionPatch(command === 'collections:apply', version ? { version, schema, language: 'en' } : undefined) + '\n');
    } else {
      const { synchronizeImages } = await import('./gameImages.js');
      const catalog = await readCatalog();
      const entries = catalog.entries.filter(e => !version || e.category === version);
      if (args.length > 2 || !entries.length) throw new Error('Choose one of: ' + [...new Set(catalog.entries.map(e => e.category))].join(', '));
      const assets = entries.map(e => ({ path: e.image, version: catalog.source.version }));
      const mode = command === 'images:cache' ? 'cache' : command === 'images:check' ? 'check' : 'vendor';
      stdout.write(await synchronizeImages(mode, assets) + '\n');
    }
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else if (command === 'patch:check' || command === 'patch:apply') {
  try {
    if (args.length !== 1 && (
      args.length !== 3 || !version.trim() || !schema.trim() || version.startsWith('-') || schema.startsWith('-')
    )) {
      throw new Error(`Usage: npm run data -- ${command} [<version> <schema>]`);
    }
    const pins = args.length === 3 ? { version, schema, language: 'en' } : undefined;
    const report = await runQuestPatch(command === 'patch:apply', pins);
    stdout.write(`${report}\n`);
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else if (
  (args.length === 1 && ['fetch:arr', 'fetch:bard'].includes(command)) ||
  (args.length === 2 && (command === 'fetch:msq' || collectionCategory))
) {
  try {
    if (command === 'fetch:arr' || (command === 'fetch:msq' && version === '2.0')) {
      const collection = await fetchArrCollection();
      stdout.write(`Saved ${collection.quests.length} quests to src/data/quests/${arrCollectionFile}.\n`);
    } else if (command === 'fetch:msq') {
      const collection = await fetchMsqCollection(version);
      stdout.write(`Saved ${collection.quests.length} quests to src/data/quests/msq/${collection.patch}.json.\n`);
    } else {
      const { filename, snapshot } = await fetchQuestCollection(
        collectionCategory ?? 'job',
        command === 'fetch:bard' ? 'bard' : version,
      );
      stdout.write(`Saved ${snapshot.quests.length} quests to src/data/quests/${filename}.\n`);
    }
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else {
  stderr.write(`Unknown arguments: ${args.join(' ')}\nRun npm run data -- --help for usage.\n`);
  process.exitCode = 1;
}
