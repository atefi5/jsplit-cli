# jsplit-cli

A small TypeScript tool for splitting big JSONL files into byte-balanced shards. I built it for eval run logs that get too large for one editor buffer or one quick grep.

## Why

- Eval runs often produce one `.jsonl` file per job, and some jobs write hundreds of megabytes.
- Most viewers and diff tools get slow once a file crosses a few hundred thousand lines.
- Splitting by line count is easy, but line lengths vary a lot in JSONL, so byte size is the better target.

## What it does

- Reads the input line by line with `readline`.
- Writes `part-000.jsonl`, `part-001.jsonl`, and so on into the output directory.
- Starts a new shard when the current one reaches roughly `totalBytes / shards`.
- Keeps every JSONL record intact; it never cuts inside a line.
- Creates empty shard files when there are fewer lines than requested shards.
- Prints a short summary with line and byte counts per shard.

## Usage

```sh
node --experimental-strip-types src/cli.ts big.jsonl --shards 4 --out parts
```

```text
wrote 120000 lines into 4 shards
parts/part-000.jsonl  30012 lines  25100221 bytes
parts/part-001.jsonl  29998 lines  25099880 bytes
...
```

Short flags work too: `-s 4 -o parts`.

## Edge cases

- A single line larger than the target size gets its own shard.
- Blank lines are preserved as blank lines.
- The output directory is created if it does not exist.
- Shard counts below 1 are rejected.

## Tests

```sh
npm test
```

The tests use Node's built-in test runner, so there is no extra test dependency.

## Notes

This is intentionally small. It does not parse JSON records, merge files, or validate schemas. It just moves complete lines into balanced files.
