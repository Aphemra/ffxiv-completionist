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
