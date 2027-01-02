// A small document, and pairs of edits that two people make on it at once.
// Ana and Bob are functions: document -> writes. Geometry is only a version label; faces() says which faces a version has.
export const M = (x, y = 0, z = 0, sx = 1) => [sx, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
export const FACES = { w1: ['f1', 'f2', 'f3'], w2ana: ['f1', 'f2', 'f3'], w2bob: ['f1', 'f2'] }
export const faces = (v) => FACES[v] ?? ['f1', 'f2', 'f3']
const inst = (parent, definition, x) => ({ parent, definition, matrix: M(x) })
export const base = () => ({
  doc: { doc: { name: 'Plan', root: 'R', 'set:units.length': 'ftin', 'set:units.precision': 16 } },
  def: { R: { kind: 'root', version: 'r1' }, Wall: { kind: 'component', name: 'Wall', version: 'w1' }, Door: { kind: 'component', name: 'Door', version: 'd1' },
    Spare: { kind: 'component', name: 'Spare', version: 's1' }, A: { kind: 'component', name: 'A', version: 'a1' }, B: { kind: 'component', name: 'B', version: 'b1' },
    G: { kind: 'group', version: 'g1' }, H: { kind: 'group', version: 'h1' }, K: { kind: 'group', version: 'k1' } },
  inst: { a: inst('R', 'A', 0), b: inst('R', 'B', 5), i1: { ...inst('R', 'Wall', 10), name: 'North' }, i2: inst('R', 'Wall', 20), i3: inst('R', 'Wall', 30),
    g: inst('R', 'G', 100), c1: inst('G', 'Door', 1), c2: inst('G', 'Door', 2), h1: inst('R', 'H', 200), h2: inst('R', 'H', 300), k: { ...inst('R', 'K', 400), matrix: M(400, 0, 0, 2) } },
  obj: { T1: { type: 'tag', name: 'Structure', 'data:visible': true }, T2: { type: 'tag', name: 'Site', 'data:visible': true },
    s1: { type: 'scene', name: 'One', 'data:order': 'a' }, s2: { type: 'scene', name: 'Two', 'data:order': 'b' } } })
const set = (table, id, field, value) => ({ op: 'set', table, id, field, value }), add = (table, id, value) => ({ op: 'add', table, id, value }), del = (table, id) => ({ op: 'del', table, id })
// want: what a person would accept. 'both': both edits stay. 'either': one may win if the other is told. 'ask': neither may win in silence.
export const PAIRS = [
  ['Move one instance each way', 'either', [set('inst', 'i1', 'matrix', M(11))], [set('inst', 'i1', 'matrix', M(10, 9))]],
  ['Move it; rename it', 'both', [set('inst', 'i1', 'matrix', M(11))], [set('inst', 'i1', 'name', 'South')]],
  ['Rename twice', 'either', [set('inst', 'i1', 'name', 'East')], [set('inst', 'i1', 'name', 'West')]],
  ['Move an instance in a group; delete the group', 'ask', [set('inst', 'c1', 'matrix', M(7))], [del('inst', 'g'), del('inst', 'c1'), del('inst', 'c2'), del('def', 'G')]],
  ['Move an instance; delete it', 'ask', [set('inst', 'i1', 'matrix', M(11))], [del('inst', 'i1')]],
  ['Add into a group; delete the group', 'ask', [add('inst', 'new1', inst('G', 'Door', 3))], [del('inst', 'g'), del('inst', 'c1'), del('inst', 'c2'), del('def', 'G')]],
  ['Copy a group; delete the group', 'ask', [add('inst', 'new1', inst('R', 'G', 150))], [del('inst', 'g'), del('inst', 'c1'), del('inst', 'c2'), del('def', 'G')]],
  ['Delete each one of the two copies of a group', 'both', [del('inst', 'h1')], [del('inst', 'h2')]],
  ['Place an unused component; purge it', 'ask', [add('inst', 'new1', inst('R', 'Spare', 3))], [del('def', 'Spare')]],
  ['Move a into B; move b into A', 'ask', [set('inst', 'a', 'parent', 'B')], [set('inst', 'b', 'parent', 'A')]],
  ['Add an A into B; add a B into A', 'ask', [add('inst', 'n1', inst('B', 'A', 1))], [add('inst', 'n2', inst('A', 'B', 1))]],
  ['Make a group of i1 and i2; move i1', 'both or ask', [add('def', 'N', { kind: 'group', version: 'n1' }), add('inst', 'n', inst('R', 'N', 10)), set('inst', 'i1', 'parent', 'N'), set('inst', 'i1', 'matrix', M(0)), set('inst', 'i2', 'parent', 'N'), set('inst', 'i2', 'matrix', M(10))], [set('inst', 'i1', 'matrix', M(12))]],
  ['Put a tag on an instance; delete the tag', 'both', [set('inst', 'i1', 'tag:T1', true)], [del('obj', 'T1')]],
  ['Two tags on one instance, at once', 'both', [set('inst', 'i1', 'tag:T1', true)], [set('inst', 'i1', 'tag:T2', true)]],
  ['Two tags at once, kept as one list (D016)', 'both', [set('inst', 'i1', 'attr:tags', ['T1'])], [set('inst', 'i1', 'attr:tags', ['T2'])]],
  ['Edit one definition, both', 'ask', [set('def', 'Wall', 'version', 'w2ana')], [set('def', 'Wall', 'version', 'w2bob')]],
  ['Paint a face; erase that face', 'ask', [set('def', 'Wall', 'paint:f3', 'red'), set('def', 'Wall', 'version', 'w1 red')], [set('def', 'Wall', 'version', 'w2bob')]],
  ['Put a dimension on a wall; edit the wall', 'both', [add('obj', 'dim', { type: 'annotation', ref: { definition: 'Wall', version: 'w1', id: 'f1' } })], [set('def', 'Wall', 'version', 'w2bob')]],
  ['Make i1 unique; edit the wall', 'ask', [add('def', 'U', { kind: 'component', name: 'Wall 2', version: 'w1' }), set('inst', 'i1', 'definition', 'U')], [set('def', 'Wall', 'version', 'w2bob')]],
  ['Explode i1; edit the wall', 'ask', [del('inst', 'i1'), set('def', 'R', 'version', 'r2+wall')], [set('def', 'Wall', 'version', 'w2bob')]],
  ['Explode i1; move i1', 'ask', [del('inst', 'i1'), set('def', 'R', 'version', 'r2+wall')], [set('inst', 'i1', 'matrix', M(14))]],
  ['Enter a stretched group; copy it', 'both or ask', [set('def', 'K', 'version', 'k2 (twice as long)'), set('inst', 'k', 'matrix', M(400))], [add('inst', 'k2', { parent: 'R', definition: 'K', matrix: M(450, 0, 0, 2) })]],
  ['Make two components with one name', 'both', [add('def', 'n1', { kind: 'component', name: 'Window', version: 'x1' })], [add('def', 'n2', { kind: 'component', name: 'Window', version: 'x2' })]],
  ['Change the unit', 'either', [set('doc', 'doc', 'set:units.length', 'mm')], [set('doc', 'doc', 'set:units.length', 'm')]],
  ['Insert a scene at one place, both', 'both', [add('obj', 's3', { type: 'scene', name: 'Ana', 'data:order': 'aV' })], [add('obj', 's4', { type: 'scene', name: 'Bob', 'data:order': 'aV' })]],
]
