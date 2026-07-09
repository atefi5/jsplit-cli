import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { splitJsonl } from './split.ts';

const usage = `Usage: jsplit <input.jsonl> [options]

Options:
  -s, --shards <n>   number of output shards (default: 4)
  -o, --out <dir>    output directory (default: parts)
  -h, --help         show this help
`;

export async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      shards: { type: 'string', short: 's', default: '4' },
      out: { type: 'string', short: 'o', default: 'parts' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(usage);
    return 0;
  }

  const input = positionals[0];
  if (!input) {
    console.error('missing input file\n');
    console.error(usage);
    return 2;
  }

  const shards = Number(values.shards);
  if (!Number.isInteger(shards) || shards < 1) {
    console.error('--shards must be a positive integer');
    return 2;
  }

  try {
    const summary = await splitJsonl(resolve(input), shards, resolve(values.out));
    console.log(`wrote ${summary.totalLines} lines into ${summary.shards.length} shards`);
    for (const shard of summary.shards) {
      console.log(`${shard.path}  ${shard.lines} lines  ${shard.bytes} bytes`);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    return 1;
  }
}

const code = await run(process.argv.slice(2));
process.exitCode = code;
