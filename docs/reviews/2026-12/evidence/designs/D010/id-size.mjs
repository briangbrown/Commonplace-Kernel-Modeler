// D010 measurement 7: what the ids of records cost in a saved document. Run: node id-size.mjs
// A document record with D007's Building counts: 1,000 definitions and 20,000 placements, as JSON, then deflated.
import { randomBytes } from 'node:crypto'
import zlib from 'node:zlib'
const letters = 'abcdefghijkmnpqrstuvwxyz23456789'                       // 32 symbols, 5 random bits each
const random = () => [...randomBytes(20)].map((b) => letters[b & 31]).join('')
const session = (name) => { let n = 0; return () => `${name}-${(n++).toString(36)}` }
const names = (k) => { const s = Array.from({ length: k }, () => session(random().slice(0, 12))); let i = 0; return () => s[Math.floor(i++ / 50) % k]() } // sessions of 50 objects in turn
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
function record(id) {
  seed = 7
  const definitions = Array.from({ length: 1000 }, (_, i) => ({ id: id(), kind: i ? (i % 3 ? 'component' : 'group') : 'root', version: id(), faces: {}, edges: {}, attributes: {} }))
  const instances = Array.from({ length: 20000 }, () => {
    const a = Math.round(rnd() * 4) * Math.PI / 2, [c, s] = [Math.cos(a), Math.sin(a)], at = () => Math.round(rnd() * 60000) / 1000
    return { id: id(), parent: definitions[0].id, definition: definitions[1 + Math.floor(rnd() * 999)].id, matrix: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, at(), at(), at(), 1], attributes: {} }
  })
  return { id: random(), definitions, instances }
}
for (const [name, id] of [['20 random characters', random], ['session and count, one session', names(1)], ['session and count, 20 sessions', names(20)], ['session and count, 400 sessions', names(400)]]) {
  const text = JSON.stringify(record(id)); console.log(name.padEnd(34), 'JSON', text.length, 'deflated', zlib.deflateRawSync(text).length)
}
