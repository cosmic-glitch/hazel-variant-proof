// Exhaust a small catalog space against an independent expected decision table.
import assert from 'node:assert/strict'
import {decide} from './decide.mjs'
const hit=excerpt=>({excerpt})
const legacy=hit('OLD /a | L | bronze | 2')
const proposed='/sku?variant=B'
let checked=0
for(const a of ['1','2','?','absent']){
 for(const b of ['1','2','?','absent']){
  const offers=[]
  if(a!=='absent')offers.push(hit('NEW /sku?variant=A | L | bronze | '+a))
  if(b!=='absent')offers.push(hit('NEW /sku?variant=B | L | bronze | '+b))
  const expected=a==='?'||b==='?'?'HOLD units':
   a==='2'&&b==='2'?'HOLD ambiguous':
   b==='2'?'KEEP':a==='2'?'REVIEW /sku?variant=A':'HOLD missing'
  for(const other of [[],[hit('NEW /z | L | red | 2')],[hit('NEW /z | W | bronze | 2')]]){
   for(const input of [[legacy,...offers,...other],[...other,...offers.slice().reverse(),legacy]]){
    assert.equal(decide(input,'/a',proposed),expected)
    checked++
   }
  }
 }
}
assert.equal(decide([legacy,legacy],'/a',proposed),'HOLD source')
assert.equal(decide([legacy,hit('NEW /sku?variant=B | L | bronze | 2'),hit('NEW /sku?variant=B | L | bronze | 1')],'/a',proposed),'HOLD ambiguous')
assert.throws(()=>decide([legacy,hit('NEW /b | L | bronze | 0')],'/a',proposed),/invalid/)
console.log(checked+' catalog permutations plus duplicate and malformed row checks passed')
