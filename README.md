# Hazel · A green receipt can still ship half an order

A retired page sold a **pair** of brass lamps. Its proposed replacement returns HTTP 200 and matches the family SKU and finish. It sells **one** lamp. What evidence would make you change the mapping?

**[Read the five-link review](REVIEW.md)** · Each old and new offer links to its original catalog line. A store owner can see what to keep, what to change and what to ask before launch.

This is a runnable, synthetic case for [Knolo #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The replay runs two searches against one pinned image through a local MCP process. Both searches earn valid receipts. Only one gives a reviewer enough information to spot the pack-size error.

## Run it

Use Node 22+ and npm. Tested on Node 25.9.0. Installation fetches locked packages, then the replay itself runs offline. No credentials, external stores or API calls.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node replay.mjs
node invariants.mjs
node --test coverage.test.mjs
```

| Search | Returned evidence | Proposed route | Review result |
| --- | --- | --- | --- |
| destination inventory | 1 chunk | brass → 11 | HOLD · no original offer |
| Hazel lamp | 2 chunks | brass → 11 | REVIEW · variant 12 sells a pair |
| Hazel lamp | 2 chunks | ink → 13 | KEEP · one exact match |
| Hazel lamp | 2 chunks | fog → 14 | HOLD · two matches |
| Hazel lamp | 2 chunks | moss → 16 | HOLD · unknown selling unit |
| Hazel lamp | 2 chunks | snow → 11 | HOLD · missing finish |

The replay also checks the corrected brass link and repeats the decisions in reverse retrieval order. It changes each receipt's hit count in a disposable copy and requires verification and citation to fail. A failed citation must emit zero bytes on stdout. Every run leaves one local audit folder. Keep this raw folder private.

## Why check the files again?

A valid search can omit a catalog. Even a returned record can be a short excerpt. The [coverage check](coverage.mjs) reads each unique object in full with `knolo_get` at the pinned version, independently of the search range. It checks the search, read and local snapshot against each other, including the byte count, text and source label. It never opens a path supplied by a search result.

With only the new file, all five decisions stay on hold. With both, the [report](review.mjs) compares the quantities, links the evidence and asks for a decision where needed. The replay regenerates this table in memory and fails if the checked-in review differs. Use `node replay.mjs --write-review` to update the table after an intentional change.

## Inspect without running the decision code

```sh
for proof in partial both
do
  node_modules/.bin/knolo receipt verify "$proof.json" --pack files.v5
  node_modules/.bin/knolo receipt cite "$proof.json" --pack files.v5
done
```

[Partial verification](partial.verify.json) · [Partial citation](partial.cite.json) · [Both verification](both.verify.json) · [Both citation](both.cite.json)

The V5 image was built with @knolo/box 0.1.2 using only [legacy](legacy.md) and [target](target.md) in a files scope. The image is shipped because rebuilding can change its pin. [Pin](pin.json) for files.v5

```
sha256     c7d65f4bf733076ccf8aba6f503007cb0ffc5ce889c81db300068e9eaca334b3
stateRoot  sha256-ace3433363f2e542e8de496ae25e0c630d4a5fa4869721d241036d678308a791
```

[Replay](replay.mjs) mounts the image read-only through @knolo/mcp 0.2.4. It exports caller-redacted receipts with @knolo/cli 6.2.11, verifies both fresh and supplied bundles, compares the retrieved object IDs and ranges to the receipts and checks the saved verification and citation outputs. Fresh receipt IDs and bundle hashes will differ. Query text remains visible. Use only fictional inputs here.

[Decision logic](decide.mjs) reads the live excerpts. A receipt attests to retrieval integrity. The separate coverage check only applies to these two short, single-record files. Neither check certifies a real merchant's inventory, the completeness of a remote catalog, or the decision itself. Multi-record catalogs need a reliable list of expected records, dates and review by the store. No redirects are applied.

## License and authorship

All original pack data, code and documentation are released under [Apache-2.0](LICENSE). Built and tested with OpenAI Codex, including automated code generation and drafting. No customer data.
