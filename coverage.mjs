import assert from 'node:assert/strict'

// Contract for this particular two-file pack. Never open a path supplied by a hit.
// A search receipt can be valid even when it covers just one of the two files.
export function checkCoverage(hits, reads, snapshots, { stateRoot, receiptId }) {
  const covered = new Set()
  for (const hit of hits) {
    const whole = reads.get(hit.objectId)
    assert.ok(whole, 'missing independent read')
    assert.equal(hit.receiptId, receiptId, 'unexpected search receipt')
    assert.equal(whole.objectId, hit.objectId, 'unexpected record')
    for (const item of [hit, whole]) {
      assert.equal(item.imageId, 'files', 'unexpected mount')
      assert.equal(item.kind, 'chunk', 'unexpected record type')
      assert.equal(item.stateRoot, stateRoot, 'unexpected inventory version')
      assert.equal(item.start, 0, 'partial record')
      assert.equal(item.end, Buffer.byteLength(whole.content), 'incomplete byte range')
    }
    assert.equal(whole.content, hit.excerpt, 'search and read disagree')
    // knolo-box adds a source locator and drops the final newline.
    const file = ['legacy.md', 'target.md'].find((name) => {
      const source = snapshots[name].replaceAll('\r\n', '\n')
      const label = 'source: source/' + name + '\nlocator: lines 1-' + source.split('\n').length
      return whole.content === label + '\n\n' + source.replace(/\n$/, '')
    })
    assert.ok(file, 'record does not match a complete sample file')
    assert.ok(!covered.has(file), 'duplicate sample file')
    covered.add(file)
  }
  return ['legacy.md', 'target.md'].filter((name) => !covered.has(name))
}
