import { argv, stderr, stdout } from 'node:process';
import { fetchQuestPreview } from './fetchQuestPreview.js';
import { fetchBardCollection } from './fetchBardCollection.js';
import { fetchArrCollection } from './fetchArrCollection.js';
import { fetchMsqCollection } from './fetchMsqCollection.js';
import { runQuestPatch } from './questPatchReview.js';

const help = `FFXIV Completionist data CLI

Usage: npm run data -- [command]

Commands:
  fetch:quest  Refresh the pinned quest preview from XIVAPI.
  fetch:bard   Refresh the pinned Bard quest collection from XIVAPI.
  fetch:arr    Refresh the pinned A Realm Reborn 2.0 MSQ from XIVAPI.
  fetch:msq <patch>  Refresh one pinned MSQ collection, starting with patch 2.1.
  patch:check [<version> <schema>]  Review the latest or a specific XIVAPI snapshot.
  patch:apply [<version> <schema>]  Rebuild using reviewed or explicit pins.

Options:
  -h, --help  Show this help message.
`;

const args = argv.slice(2);

const [command, version, schema] = args;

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
} else if (args.length === 2 && command === 'fetch:msq') {
  try {
    const snapshot = await fetchMsqCollection(version);
    stdout.write(`Saved ${snapshot.quests.length} quests to src/data/msq/${snapshot.patch}.json.\n`);
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else if (args.length === 1 && ['fetch:quest', 'fetch:bard', 'fetch:arr'].includes(args[0])) {
  try {
    if (args[0] === 'fetch:bard') {
      const collection = await fetchBardCollection();
      stdout.write(`Saved ${collection.quests.length} Bard quests to src/data/bard-job-quests.json.\n`);
    } else if (args[0] === 'fetch:arr') {
      const collection = await fetchArrCollection();
      stdout.write(`Saved ${collection.quests.length} ARR quests to src/data/arr-2.0-msq.json.\n`);
    } else {
      const quest = await fetchQuestPreview();
      stdout.write(`Saved ${quest.name} (${quest.source.rowId}) to src/data/quest-preview.json.\n`);
    }
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else {
  stderr.write(`Unknown arguments: ${args.join(' ')}\nRun npm run data -- --help for usage.\n`);
  process.exitCode = 1;
}
