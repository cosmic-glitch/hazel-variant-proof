import assert from 'node:assert/strict'
import { decide, offers } from './decide.mjs'

// Only the proposed mappings are inputs to the review. All matches and line
// numbers come from the independently checked records in this replay.
const proposals = [
  ['/brass', 11],
  ['/ink', 13],
  ['/fog', 14],
  ['/moss', 16],
  ['/snow', 11],
]
const advice = {
  KEEP: 'Keep the proposed link.',
  'HOLD ambiguous': 'Hold. Ask which of the matching offers is current.',
  'HOLD units': 'Hold. Ask how many lamps the new offer contains.',
  'HOLD missing': 'Hold. Ask whether this finish was discontinued.',
}

export function renderReview(partial, both, sources) {
  const rows = offers(both)
  function cite(row) {
    const old = row.id.startsWith('OLD ')
    const file = old ? 'legacy.md' : 'target.md'
    const line = sources[file].split(/\r?\n/).indexOf(row.line) + 1
    assert.ok(line, 'missing evidence line')
    const label = old ? row.id.slice(4) : 'Variant ' + row.id.split('=')[1]
    const units =
      row.qty === '?' ? 'unit count unknown' : row.qty + (row.qty === '1' ? ' lamp' : ' lamps')
    return '[' + label + '](' + file + '#L' + line + ') · ' + units
  }
  const results = proposals.map(([path, id]) => {
    const proposed = '/lamp?variant=' + id
    assert.equal(decide(partial, path, proposed), 'HOLD source')
    const decision = decide(both, path, proposed)
    const old = rows.find((r) => r.id === 'OLD ' + path)
    const offer = rows.find((r) => r.id === 'NEW ' + proposed)
    const options = rows.filter(
      (r) =>
        r.id.startsWith('NEW ') &&
        r.sku === old.sku &&
        r.finish === old.finish &&
        r.id !== offer.id,
    )
    let action = advice[decision]
    if (decision.startsWith('REVIEW ')) {
      const better = decision.slice('REVIEW '.length)
      assert.equal(decide(both, path, better), 'KEEP')
      assert.ok(options.some((r) => r.id === 'NEW ' + better))
      action = 'Review variant ' + better.split('=')[1] + ' instead.'
    }
    assert.ok(action, 'unhandled review decision')
    return {
      decision,
      cells: [
        cite(old),
        cite(offer) + ' · ' + offer.finish,
        options.map(cite).join(', ') || 'None',
        action,
      ],
    }
  })
  const count = (prefix) => results.filter((r) => r.decision.startsWith(prefix)).length
  return [
    '# Hazel · Link review',
    '',
    '**' +
      count('KEEP') +
      ' keep · ' +
      count('REVIEW') +
      ' proposed correction · ' +
      count('HOLD') +
      ' on hold**',
    '',
    'Every proposed page opens. A shopper following the brass link would receive only half of the original pair. Check the replacement with the store owner before making changes.',
    '',
    '| Original offer | Proposed page | Other offers in this finish | Next step |',
    '| --- | --- | --- | --- |',
    ...results.map((r) => '| ' + r.cells.join(' | ') + ' |'),
    '',
    '## What supports this review?',
    '',
    '1. The [destination search](partial.verify.json) passed verification. Without the original catalog, all five decisions were on hold.',
    '2. The [broader search](both.verify.json) also passed. The replay read each returned record separately and compared the complete text with the [original](legacy.md) and [replacement](target.md) files. Select any item in the table to inspect the original line.',
    '3. The [decision rules](decide.mjs) require the same product, finish and pack size. Two equally good matches or an unknown quantity require a person to decide.',
    '',
    'This is a fictional catalog. No redirects have been applied. [Reproduce the review](README.md#run-it).',
    '',
  ].join('\n')
}
