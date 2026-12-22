import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { checkCoverage } from './coverage.mjs'
import { renderReview } from './review.mjs'
import { decide } from './decide.mjs'
import { createInterface } from 'node:readline'
const read = (file) => JSON.parse(fs.readFileSync(file))
const save = (file, obj) => fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n')
const dir = fs.mkdtempSync(path.resolve('audit-'))
const config = dir + '/config.json'
const pin = read('./pin.json')
save(config, {
  agentId: 'box',
  auditDir: dir + '/audit',
  mounts: [
    {
      id: 'files',
      path: path.resolve('./files.v5'),
      ...pin,
      policyPath: path.resolve('./policy.json'),
      agents: ['box'],
      principal: 'box:reader',
    },
  ],
})
const messages =
  [
    {
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        clientInfo: { name: 'hazel', version: '1' },
        capabilities: {},
      },
    },
    { method: 'notifications/initialized' },
    ...['destination inventory', 'Hazel lamp'].map((query, i) => ({
      id: 2 + i,
      method: 'tools/call',
      params: { name: 'knolo_search', arguments: { query } },
    })),
  ]
    .map((m) => JSON.stringify({ jsonrpc: '2.0', ...m }))
    .join('\n') + '\n'
const child = spawn('node_modules/.bin/knolo-mcp', ['--config', config], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const stream = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
const timeout = setTimeout(() => child.kill(), 10000)
const replies = []
const reads = new Map()
try {
  for (const line of messages.trim().split('\n')) {
    child.stdin.write(line + '\n')
    if (!JSON.parse(line).id) continue
    const reply = JSON.parse((await stream.next()).value)
    assert.ok(reply.result && !reply.result.isError, JSON.stringify(reply.error || reply.result))
    replies.push(reply.result)
  }
  // Fetch each complete record independently. Do not inherit the search range.
  let requestId = 4
  for (const search of replies.slice(1)) {
    for (const { imageId, objectId, stateRoot } of JSON.parse(search.content[0].text).hits) {
      if (reads.has(objectId)) continue
      const params = { name: 'knolo_get', arguments: { imageId, objectId, stateRoot } }
      const id = requestId++
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params }) + '\n')
      const reply = JSON.parse((await stream.next()).value)
      assert.equal(reply.id, id)
      assert.ok(reply.result && !reply.result.isError, 'knolo_get failed')
      reads.set(objectId, JSON.parse(reply.result.content[0].text))
    }
  }
} finally {
  clearTimeout(timeout)
  child.stdin.end()
}
save(dir + '/responses.json', replies)
const cli = (...args) =>
  JSON.parse(execFileSync('node_modules/.bin/knolo', args, { encoding: 'utf8' }))
const records = fs.readdirSync(dir + '/audit').map((f) => read(dir + '/audit/' + f))
assert.equal(records.length, 2)
const sample = process.argv.includes('--record') ? '.' : dir
const snapshots = Object.fromEntries(
  ['legacy.md', 'target.md'].map((f) => [f, fs.readFileSync(f, 'utf8')]),
)
const checked = []
for (const [i, name] of ['partial', 'both'].entries()) {
  const query = ['destination inventory', 'Hazel lamp'][i]
  const record = records.find((r) => r.query === query)
  const hits = JSON.parse(replies[i + 1].content[0].text).hits
  const file = sample + '/' + name + '.json'
  cli('receipt', 'export', record.receiptId, '--config', config, '--out', file, '--redact')
  for (const proof of new Set([file, './' + name + '.json'])) {
    const result = cli('receipt', 'verify', proof, '--pack', './files.v5')
    assert.equal(result.ok, true)
    assert.equal(result.decision, 'allow')
    assert.equal(result.redactedCaller, true)
    assert.equal(result.byteSha256, pin.sha256)
    const cite = cli('receipt', 'cite', proof, '--pack', './files.v5')
    assert.equal(cite.pack.stateRoot, pin.stateRoot)
    const { receipt } = read(proof)
    assert.equal(receipt.query, query)
    assert.equal(hits.length, i + 1)
    assert.deepEqual(
      hits.map(({ objectId, start, end }) => ({ objectId, start, end })),
      receipt.returned,
    )
    if (sample === '.') {
      save('./' + name + '.verify.json', result)
      save('./' + name + '.cite.json', cite)
    } else if (proof.startsWith('./')) {
      assert.deepEqual(read('./' + name + '.verify.json'), result)
      assert.deepEqual(read('./' + name + '.cite.json'), cite)
    }
  }
  const modified = read(file)
  modified.receipt.hitCount += 1
  save(dir + '/altered.json', modified)
  for (const action of ['verify', 'cite']) {
    const attempt = spawnSync('node_modules/.bin/knolo', [
      'receipt',
      action,
      dir + '/altered.json',
      '--pack',
      './files.v5',
    ])
    assert.ok(attempt.status > 0)
    if (action === 'cite') assert.equal(attempt.stdout.length, 0)
  }
  const missing = checkCoverage(hits, reads, snapshots, {
    stateRoot: pin.stateRoot,
    receiptId: record.receiptId,
  })
  assert.deepEqual(missing, i ? [] : ['legacy.md'])
  checked.push(hits)
  console.log(
    name,
    missing.length ? 'Missing ' + missing.join(', ') : 'Both sample files match independent reads',
  )
  const test = (path, id, expected) => {
    const verdict = decide(hits, path, '/lamp?variant=' + id)
    assert.equal(verdict, expected)
    assert.equal(decide([...hits].reverse(), path, '/lamp?variant=' + id), expected)
    console.log(name, path, id, verdict)
  }
  test('/brass', 11, i ? 'REVIEW /lamp?variant=12' : 'HOLD source')
  if (i) {
    test('/ink', 13, 'KEEP')
    test('/fog', 14, 'HOLD ambiguous')
    test('/moss', 16, 'HOLD units')
    test('/snow', 11, 'HOLD missing')
    test('/brass', 12, 'KEEP')
  }
}
const report = renderReview(checked[0], checked[1], snapshots)
assert.equal(report, renderReview(checked[0], [...checked[1]].reverse(), snapshots))
if (process.argv.includes('--write-review')) fs.writeFileSync('REVIEW.md', report)
assert.equal(fs.readFileSync('REVIEW.md', 'utf8').replaceAll('\r\n', '\n'), report)
console.log('REVIEW.md matches the replay')
