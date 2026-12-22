import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCoverage } from './coverage.mjs'

// Two short, independent fixtures including multibyte text and a CRLF checkout.
const snapshots = { 'legacy.md': 'Café\r\n', 'target.md': 'Set of two\n' }
const identity = { stateRoot: 'sample-root', receiptId: 'sample-query' }
function fixture() {
  const hits = []
  const reads = new Map()
  for (const [objectId, text] of [
    ['one', 'source/legacy.md\nlocator: lines 1-2\n\nCafé'],
    ['two', 'source/target.md\nlocator: lines 1-2\n\nSet of two'],
  ]) {
    const content = 'source: ' + text
    const item = {
      ...identity,
      objectId,
      imageId: 'files',
      kind: 'chunk',
      start: 0,
      end: Buffer.byteLength(content),
    }
    hits.push({ ...item, excerpt: content })
    reads.set(objectId, { ...item, content })
  }
  return { hits, reads }
}
test('coverage is independent of order and shows the absent side', () => {
  const { hits, reads } = fixture()
  const missing = (items) => checkCoverage(items, reads, snapshots, identity)
  assert.deepEqual(missing([]), ['legacy.md', 'target.md'])
  assert.deepEqual(missing([hits[0]]), ['target.md'])
  assert.deepEqual(missing([hits[1]]), ['legacy.md'])
  assert.deepEqual(missing(hits), [])
  assert.deepEqual(missing(hits.reverse()), [])
})
for (const [name, change, message] of [
  ['read unavailable', (h, r) => r.delete('one'), /missing independent read/],
  ['wrong mount', (h) => (h[0].imageId = 'elsewhere'), /unexpected mount/],
  ['wrong query', (h) => (h[0].receiptId = 'other'), /unexpected search receipt/],
  ['stale read', (h, r) => (r.get('one').stateRoot = 'old'), /inventory version/],
  ['swapped object', (h, r) => r.set('one', r.get('two')), /unexpected record/],
  ['repeated hit', (h) => h.push(h[0]), /duplicate sample file/],
  ['clipped start', (h) => h[0].start++, /partial record/],
  ['code units instead of bytes', (h) => (h[0].end = h[0].excerpt.length), /byte range/],
  [
    'text changed at equal length',
    (h) => (h[0].excerpt = h[0].excerpt.replace('Café', 'Rosé')),
    /disagree/,
  ],
  [
    'read clipped too',
    (h, r) => {
      const obj = r.get('two')
      h[1].excerpt = obj.content = obj.content.slice(0, -4)
      h[1].end = obj.end = Buffer.byteLength(obj.content)
    },
    /complete sample file/,
  ],
  ['snapshot changed', (h, r, s) => (s['target.md'] = 'Set of six\n'), /complete sample file/],
]) {
  test('refuses ' + name, () => {
    const { hits, reads } = fixture()
    const files = { ...snapshots }
    change(hits, reads, files)
    assert.throws(() => checkCoverage(hits, reads, files, identity), message)
  })
}
