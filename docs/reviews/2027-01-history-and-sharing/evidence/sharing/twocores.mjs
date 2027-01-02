// Run: node twocores.mjs     Two (and three) cores on one loaded kernel, edits interleaved at every await, against the same edits alone.
import { building, open, edits, run, byPlace } from './house.mjs'
const plain = (x) => JSON.parse(JSON.stringify(x)), b = await building(), E = edits(await open(b.text), b.g), keys = Object.keys(E)
// the saved records with ids renamed by order of appearance (as the study of commands did)
function bits(core) { const o = JSON.parse(core.save()); const names = new Map(); const walk = (x) => typeof x === 'string' ? (/^[a-z0-9]{6,12}_[a-z0-9]+$|^[dit]-[a-z0-9]+$|^sweep-\d+$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]+$/.test(x) ? names.get(x) ?? (names.set(x, 'n' + names.size), names.get(x)) : x) : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([a, c]) => [walk(a), walk(c)])) : x; delete o.generator; return JSON.stringify(walk(o)) }
const ids = (core) => new Set(JSON.stringify(JSON.parse(core.save())).match(/[a-z0-9]{6,12}_[a-z0-9]+/g)), base = new Set(b.text.match(/[a-z0-9]{6,12}_[a-z0-9]+/g))
const alone = {}; for (const k of keys) { const c = await open(b.text); await run(c, plain(E[k][1])); alone[k] = bits(c) }
let same = 0, n = 0, clash = 0
for (const A of keys) for (const B of keys) { const [x, y] = [await open(b.text), await open(b.text)]; await Promise.all([run(x, plain(E[A][1])), run(y, plain(E[B][1]))]); n += 2; same += (bits(x) === alone[A]) + (bits(y) === alone[B]); const mx = [...ids(x)].filter((i) => !base.has(i)), my = new Set([...ids(y)].filter((i) => !base.has(i))); clash += mx.filter((i) => my.has(i)).length }
console.log('runs side by side', n, 'equal in every bit to the run alone', same, '| new ids that both cores gave out', clash)
