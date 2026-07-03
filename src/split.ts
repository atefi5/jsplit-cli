import { createReadStream, createWriteStream, type WriteStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { finished } from 'node:stream/promises';

export interface ShardPlan {
  index: number;
  path: string;
  bytes: number;
  lines: number;
}

export interface SplitSummary {
  totalBytes: number;
  totalLines: number;
  shards: ShardPlan[];
}

function shardPath(outDir: string, index: number): string {
  return join(outDir, `part-${String(index).padStart(3, '0')}.jsonl`);
}

function assertShardCount(shards: number): void {
  if (!Number.isInteger(shards) || shards < 1) {
    throw new Error('shard count must be a positive integer');
  }
}

async function closeStream(stream: WriteStream): Promise<void> {
  stream.end();
  await finished(stream);
}

export async function splitJsonl(
  inputPath: string,
  shards: number,
  outDir: string,
): Promise<SplitSummary> {
  assertShardCount(shards);

  const info = await stat(inputPath);
  if (!info.isFile()) {
    throw new Error(`input is not a file: ${inputPath}`);
  }

  await mkdir(outDir, { recursive: true });

  const targetBytes = Math.max(1, Math.ceil(info.size / shards));
  const plans: ShardPlan[] = [];
  let currentIndex = 0;
  let currentBytes = 0;
  let writer: WriteStream | undefined;

  const openShard = (index: number): WriteStream => {
    const path = shardPath(outDir, index);
    plans.push({ index, path, bytes: 0, lines: 0 });
    writer = createWriteStream(path, { flags: 'w' });
    return writer;
  };

  const lastPlan = (): ShardPlan => {
    const plan = plans[plans.length - 1];
    if (!plan) {
      throw new Error('shard plan missing');
    }
    return plan;
  };

  const input = createReadStream(inputPath, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });

  for await (const line of lines) {
    const text = `${line}\n`;
    const size = Buffer.byteLength(text, 'utf8');

    if (writer && currentBytes >= targetBytes && currentIndex < shards - 1) {
      await closeStream(writer);
      writer = undefined;
      currentIndex += 1;
      currentBytes = 0;
    }

    if (!writer) {
      writer = openShard(currentIndex);
    }

    writer.write(text);
    currentBytes += size;
    const plan = lastPlan();
    plan.bytes += size;
    plan.lines += 1;
  }

  if (writer) {
    await closeStream(writer);
  }

  for (let index = plans.length; index < shards; index += 1) {
    const path = shardPath(outDir, index);
    await writeFile(path, '');
    plans.push({ index, path, bytes: 0, lines: 0 });
  }

  return {
    totalBytes: plans.reduce((sum, plan) => sum + plan.bytes, 0),
    totalLines: plans.reduce((sum, plan) => sum + plan.lines, 0),
    shards: plans,
  };
}
