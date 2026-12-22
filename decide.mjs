// A valid receipt identifies retrieved objects. It does not judge a mapping.
export function offers(hits) {
  return hits
    .flatMap((h) => h.excerpt.split('\n'))
    .filter((s) => /^(OLD|NEW) /.test(s))
    .map((s) => {
      const [id, sku, finish, qty, ...extra] = s.split(' | ')
      if (extra.length || !sku || !finish || !/^([1-9]\d*|\?)$/.test(qty))
        throw Error('invalid inventory row')
      return { id, sku, finish, qty, line: s }
    })
}
export function decide(hits, path, proposed) {
  const rows = offers(hits)
  const sources = rows.filter((r) => r.id === 'OLD ' + path)
  if (sources.length !== 1) return 'HOLD source'
  const [old] = sources
  const candidates = rows.filter(
    (r) => r.id.startsWith('NEW ') && r.sku === old.sku && r.finish === old.finish,
  )
  if (old.qty === '?' || candidates.some((r) => r.qty === '?')) return 'HOLD units'
  const matches = candidates.filter((r) => r.qty === old.qty)
  if (!matches.length) return 'HOLD missing'
  if (matches.length !== 1 || rows.filter((r) => r.id === matches[0].id).length !== 1)
    return 'HOLD ambiguous'
  const target = matches[0].id.slice(4)
  return target === proposed ? 'KEEP' : 'REVIEW ' + target
}
