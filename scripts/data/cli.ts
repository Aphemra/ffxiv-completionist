import { argv, stderr, stdout } from 'node:process';

const help = `FFXIV Completionist data CLI

Usage: npm run data -- [--help]

Options:
  -h, --help  Show this help message.
`;

const args = argv.slice(2);

if (args.length === 0 || (args.length === 1 && ['-h', '--help'].includes(args[0]))) {
  stdout.write(help);
} else {
  stderr.write(`Unknown arguments: ${args.join(' ')}\nRun npm run data -- --help for usage.\n`);
  process.exitCode = 1;
}
