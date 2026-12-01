import { argv, stderr, stdout } from 'node:process';
import { fetchQuestPreview } from './fetchQuestPreview.js';

const help = `FFXIV Completionist data CLI

Usage: npm run data -- [command]

Commands:
  fetch:quest  Refresh the pinned quest preview from XIVAPI.

Options:
  -h, --help  Show this help message.
`;

const args = argv.slice(2);

if (args.length === 0 || (args.length === 1 && ['-h', '--help'].includes(args[0]))) {
  stdout.write(help);
} else if (args.length === 1 && args[0] === 'fetch:quest') {
  try {
    const quest = await fetchQuestPreview();
    stdout.write(`Saved ${quest.name} (${quest.source.rowId}) to src/data/quest-preview.json.\n`);
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
} else {
  stderr.write(`Unknown arguments: ${args.join(' ')}\nRun npm run data -- --help for usage.\n`);
  process.exitCode = 1;
}
