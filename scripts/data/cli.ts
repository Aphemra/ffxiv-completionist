import { argv, stderr, stdout } from 'node:process';
import { fetchQuestPreview } from './fetchQuestPreview.js';
import { fetchBardCollection } from './fetchBardCollection.js';
import { fetchArrCollection } from './fetchArrCollection.js';

const help = `FFXIV Completionist data CLI

Usage: npm run data -- [command]

Commands:
  fetch:quest  Refresh the pinned quest preview from XIVAPI.
  fetch:bard   Refresh the pinned Bard quest collection from XIVAPI.
  fetch:arr    Refresh the pinned A Realm Reborn 2.0 MSQ from XIVAPI.

Options:
  -h, --help  Show this help message.
`;

const args = argv.slice(2);

if (args.length === 0 || (args.length === 1 && ['-h', '--help'].includes(args[0]))) {
  stdout.write(help);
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
