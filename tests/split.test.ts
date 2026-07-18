import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { splitJsonl } from '../src/split.ts';

async function tempDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'jsplit-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

test('splits records into the requested number of shards', async (t) => {
  const dir = await tempDir(t);
  const input = join(dir, 'input.jsonl');
  const lines = Array.from({ length: 120 }, (_, index) =>
    JSON.stringify({ id: index, payload: 'x'.repeat(index % 17) }),
  );
  await writeFile(input, `${lines.join('\n')}\n`, 'utf8');

  const out = join(dir, 'parts');
  const summary = await splitJsonl(input, 4, out);

  assert.equal(summary.shards.length, 4);
  assert.equal(summary.totalLines, 120);

  const files = (await readdir(out)).sort();
  assert.deepEqual(files, [
    'part-000.jsonl',
    'part-001.jsonl',
    'part-002.jsonl',
    'part-003.jsonl',
  ]);

  const rebuilt = (
    await Promise.all(files.map((file) => readFile(join(out, file), 'utf8')))
  ).join('');
  assert.equal(rebuilt, `${lines.join('\n')}\n`);
});

test('balances equal-sized records across shards', async (t) => {
  const dir = await tempDir(t);
  const input = join(dir, 'equal.jsonl');
  const line = JSON.stringify({ payload: 'a'.repeat(80) });
  const lines = Array.from({ length: 100 }, () => line);
  await writeFile(input, `${lines.join('\n')}\n`, 'utf8');

  const out = join(dir, 'parts');
  const summary = await splitJsonl(input, 4, out);
  assert.deepEqual(
    summary.shards.map((shard) => shard.lines),
    [25, 25, 25, 25],
  );
});

test('rejects a zero shard count', async (t) => {
  const dir = await tempDir(t);
  const input = join(dir, 'input.jsonl');
  await writeFile(input, '{}\n', 'utf8');

  await assert.rejects(
    () => splitJsonl(input, 0, join(dir, 'parts')),
    /positive integer/,
  );
});
