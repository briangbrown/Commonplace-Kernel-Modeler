// Sessions as an architect works, as plain steps for tests/random/steps.mjs. Lengths in feet.
const UP = [0, 0, 1], F = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] };
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const box = (x, y, z, w, d) => [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]];
const C = ['#e8e0d0', '#b5651d', '#708090', '#c96f4a', '#f5f5f0'];

/** A rectangular house: walls of `t` thick, with windows that are changed again and again. */
class House {
    constructor(steps, x, y, w, d, h, { inside = null, t = 0.5, z = 0 } = {}) { Object.assign(this, { s: steps, x, y, w, d, h, t, z, grouped: inside, wins: [] }); }
    add(step) { this.s.push(this.grouped ? { ...step, inside: this.in() } : step); }
    in() { return [this.x + this.t / 2, this.y + this.d / 2, this.z + this.h / 2]; }
    walls() {
        const { x, y, z, w, d, t } = this;
        this.add({ do: 'rectangle', corners: box(x, y, z, w, d) });
        this.add({ do: 'inset', face: { at: [x + w / 2, y + d / 2, z], toward: UP }, distance: t });
        this.add({ do: 'push', face: { at: [x + t / 2, y + d / 2, z], toward: UP }, distance: this.h });
    }
    group() { this.add({ do: 'makeGroup', connectedTo: { at: [this.x + this.t / 2, this.y + this.d / 2, this.z + this.h], toward: UP } }); this.grouped = true; }
    /** A point of the outer side of a wall, `a` along it from its left end as seen from outside, `b` up. */
    on(side, a, b) { const { x, y, z, w, d } = this; return { front: [x + a, y, z + b], back: [x + w - a, y + d, z + b], right: [x + w, y + a, z + b], left: [x, y + d - a, z + b] }[side]; }
    len(side) { return side === 'front' || side === 'back' ? this.w : this.d; }
    window(side, a, sill, w, h) {
        const L = this.len(side), on = { at: this.on(side, 0.1, 0.05), toward: F[side] };
        this.add({ do: 'rectangle', on, from: [a / L, sill / this.h], to: [(a + w) / L, (sill + h) / this.h] });
        this.add({ do: 'push', face: 'last', distance: -this.t });
        const win = { side, a, sill, w, h }; this.wins.push(win); return win;
    }
    /** Moves one side of an opening: its bottom, top, left or right. */
    change(win, what, by) {
        const { side, a, sill, w, h } = win, deep = F[side].map((v) => -v * this.t / 2), at = (p, q) => this.on(side, p, q).map((v, i) => v + deep[i]);
        const along = this.on(side, 1, 0).map((v, i) => v - this.on(side, 0, 0)[i]);
        const f = { bottom: [at(a + w / 2, sill), UP], top: [at(a + w / 2, sill + h), [0, 0, -1]], left: [at(a, sill + h / 2), along], right: [at(a + w, sill + h / 2), along.map((v) => -v)] }[what];
        this.add({ do: 'push', face: { at: f[0], toward: f[1] }, distance: -by }); // by > 0: the opening grows
        if (what === 'bottom') { win.sill -= by; win.h += by; } if (what === 'top') win.h += by; if (what === 'left') { win.a -= by; win.w += by; } if (what === 'right') win.w += by;
    }
    raise(by) { this.add({ do: 'push', face: { at: [this.x + this.t / 2, this.y + 0.1, this.z + this.h], toward: UP }, distance: by }); this.h += by; }
}
/** A solid on its own: outline, push, group. */
function solid(s, x, y, z, w, d, h, { group = true, paint = null, name = null } = {}) {
    s.push({ do: 'rectangle', corners: box(x, y, z, w, d) }, { do: 'push', face: 'last', distance: h });
    const top = { at: [x + w / 2, y + d / 2, z + h], toward: UP };
    if (paint) s.push({ do: 'paint', faces: [top, { at: [x + w / 2, y, z + h / 2], toward: F.front }], color: paint });
    if (group) { s.push({ do: 'makeGroup', connectedTo: top }); if (name) s.push({ do: 'rename', group: [x + w / 2, y + d / 2, z + h / 2], name }); }
}
/** Follow me: a molding of `p` around a flat outline. */
function molding(s, x, y, z, w, d, p = 0.5) {
    s.push({ do: 'rectangle', corners: box(x, y, z, w, d) }, { do: 'line', closed: true, points: [[x + w / 2, y, z], [x + w / 2, y, z + p], [x + w / 2, y - p, z + p], [x + w / 2, y - p, z]] },
        { do: 'followMe', path: { around: { at: [x + w / 2, y + d / 2, z], toward: UP } }, profile: { at: [x + w / 2, y - p / 2, z + p / 2], toward: [1, 0, 0] } });
}

/** 1. A house with an addition and a garage. Its walls are a group, and windows are drawn, moved and resized over and over. */
export function house() {
    const s = [], h = new House(s, 0, 0, 40, 28, 9);
    h.walls(); h.group(); s.push({ do: 'rename', group: h.in(), name: 'Walls' });
    for (const [side, list] of [['front', [3, 10, 24, 32]], ['back', [4, 14, 26]], ['left', [5, 16]], ['right', [6, 18]]]) for (const a of list) h.window(side, a, 3, 3, 4);
    h.window('front', 17, 0.5, 3.5, 6.5);
    s.push({ do: 'paint', faces: [{ at: h.on('front', 0.1, 0.1), toward: F.front }, { at: h.on('left', 0.1, 0.1), toward: F.left }], color: C[0], inside: h.in() });
    solid(s, -1, -1, -1, 42, 30, 1, { name: 'Slab', paint: C[2] });
    // gable roof
    const gable = (y) => ({ do: 'line', closed: true, points: [[-2, y, 9], [42, y, 9], [20, y, 19]] });
    s.push(gable(-2), { do: 'push', face: { at: [20, -2, 12], toward: F.front }, distance: -32 }, { do: 'paint', faces: [{ at: [9, 14, 14], toward: [-0.4138, 0, 0.9104] }, { at: [31, 14, 14], toward: [0.4138, 0, 0.9104] }], color: C[1] },
        { do: 'makeGroup', connectedTo: { at: [20, -2, 12], toward: F.front } }, { do: 'rename', group: [20, 14, 12], name: 'Roof' });
    solid(s, 30, 18, 9, 3, 3, 13, { name: 'Chimney', paint: C[3] });
    // rounds of change, as after talks with a client
    const ways = ['bottom', 'right', 'top', 'left', 'right'];
    for (let round = 0; round < 18; round++) {
        h.wins.forEach((w, i) => { if ((i + round) % 2) return; h.change(w, ways[(i + round) % 5], [0.5, 0.25, -0.25, 0.5, -0.5][(round + i) % 5]); if ((i * 7 + round) % 5 === 0) h.add({ do: 'correct', distance: -0.3 }); });
        if (round % 3 === 1) { h.add({ do: 'undo', times: 3 }); h.add({ do: 'redo', times: 3 }); }
        if (round === 1) { h.raise(1); s.push({ do: 'move', groups: [[20, 14, 12]], by: [0, 0, 1] }, { do: 'move', groups: [[31.5, 19.5, 15]], by: [0, 0, 1] }); }
        if (round === 2) { solid(s, 50, 0, 0, 12, 0.5, 9, { name: 'Partition' }); s.push({ do: 'move', groups: [[56, 0.25, 4]], by: [-36, 12, 0] }, { do: 'move', groups: [[20, 12.25, 4]], by: [0, 8, 0], copy: true }, { do: 'turn', groups: [[20, 20.25, 4]], about: [20, 20.25, 0], axis: UP, degrees: 90 }); }
        if (round === 3) molding(s, -1, -1, 9.9, 42, 30);
        if (round === 4) { s.push({ do: 'paint', faces: [{ at: h.on('front', 0.1, 0.1), toward: F.front }], color: C[4], inside: h.in() }, { do: 'scale', groups: [[31.5, 19.5, 16]], about: [30, 18, 10], by: [1.25, 1, 1] }, { do: 'paint', groups: [[20, 14, 13]], color: C[2] }); }
        if (round === 5) { // steps in front of the door
            for (let k = 0; k < 3; k++) solid(s, 16, -2 - k, -1, 6, 1, 0.9 - 0.3 * k, {});
            s.push({ do: 'circle', center: [14, -4, -1], radius: 0.4, normal: UP }, { do: 'push', face: 'last', distance: 9 }, { do: 'makeGroup', connectedTo: { at: [14, -4, 8], toward: UP } }, { do: 'move', groups: [[14, -4, 4]], by: [10, 0, 0], copy: true });
        }
    }
    return s;
}
/** 2. An office: columns, slabs and a facade of one repeated panel, which is edited in its group so that all copies change. */
export function office() {
    const s = []; solid(s, 0, 0, 0, 100, 60, 1, { name: 'Slab' });
    solid(s, 3, 3, 1, 1.5, 1.5, 11, { name: 'Column' });
    for (let i = 1; i < 5; i++) s.push({ do: 'move', groups: [[3.75, 3.75, 6]], by: [i * 20, 0, 0], copy: true });
    for (let j = 1; j < 3; j++) for (let i = 0; i < 5; i++) s.push({ do: 'move', groups: [[3.75 + i * 20, 3.75, 6]], by: [0, j * 24, 0], copy: true });
    const p = new House(s, 0, -3, 10, 0.5, 11, { z: 1 }); // the panel: one plate
    s.push({ do: 'rectangle', corners: box(0, -3, 1, 10, 0.5) }, { do: 'push', face: 'last', distance: 11 }, { do: 'makeGroup', connectedTo: { at: [5, -2.75, 12], toward: UP } }, { do: 'rename', group: [5, -2.75, 6], name: 'Panel' });
    p.grouped = true; p.t = 0.5; p.in = () => [5, -2.75, 6];
    for (let i = 1; i < 10; i++) s.push({ do: 'move', groups: [[5, -2.75, 6]], by: [i * 10, 0, 0], copy: true });
    const wins = [p.window('front', 1, 3, 3.5, 6), p.window('front', 5.5, 3, 3.5, 6), p.window('front', 1, 0.5, 8, 1.5)];
    for (let round = 0; round < 24; round++) {
        wins.forEach((w, i) => { p.change(w, ['top', 'bottom', 'top'][i], [0.5, -0.5, 0.25, -0.25][(round + i) % 4]); if (round % 3 === i) p.add({ do: 'correct', distance: [0.3, -0.3][round % 2] }); });
        if (round % 4 === 1) p.add({ do: 'paint', faces: [{ at: p.on('front', 0.1, 0.1), toward: F.front }], color: C[round % 5] });
        if (round === 2) for (let k = 1; k < 3; k++) s.push({ do: 'move', groups: [[50, 30, 0.5]], by: [0, 0, 12 * k], copy: true });
        if (round === 4) for (let i = 0; i < 10; i++) s.push({ do: 'move', groups: [[5 + 10 * i, -2.75, 6]], by: [0, 0, 12], copy: true });
        if (round === 6) s.push({ do: 'makeUnique', group: [95, -2.75, 18] }, { do: 'rename', group: [95, -2.75, 18], name: 'Panel, corner' }, { do: 'push', face: { at: [90.1, -3, 13.1], toward: F.front }, distance: 0.5, inside: [95, -2.75, 18] });
        if (round === 7) for (let i = 0; i < 5; i++) s.push({ do: 'push', face: { at: [3.75 + 20 * i, 3.75, 12], toward: UP }, distance: i % 2 ? 0.5 : -0.5, inside: [3.75 + 20 * i, 3.75, 6] });
        if (round === 8) s.push({ do: 'undo', times: 5 });
        if (round === 9) { solid(s, 40, 20, 1, 12, 14, 30, { name: 'Core' }); solid(s, 43, 18, 1, 4, 5, 8, {}); s.push({ do: 'boolean', kind: 'subtract', group: [46, 30, 16], with: [45, 20, 5] }); }
        if (round % 2) s.push({ do: 'move', groups: [[3.75, 27.75, 6]], by: [round % 4 === 1 ? 1 : -1, 0, 0] });
    }
    for (let i = 0; i < 20; i++) s.push({ do: 'move', groups: [[5 + 10 * (i % 10), -2.75, 6]], by: [0, i < 10 ? -1 : 1, 0] });
    return s;
}
/** 3. Everything loose in the model, no group: the way of a beginner. One definition grows with every window, on two floors. */
export function loose(rounds = 9) {
    const s = [], a = new House(s, 0, 0, 36, 24, 9), b = new House(s, 50, 0, 30, 24, 18), all = [];
    a.walls(); b.walls();
    for (const h of [a, b]) for (const side of ['front', 'back', 'left', 'right']) for (let f = 0; f < h.h / 9; f++) for (let x = 2.5; x + 3 < h.len(side); x += 6) all.push([h, h.window(side, x, 3 + 9 * f, 3, 4)]);
    for (let round = 0; round < rounds; round++) all.forEach(([h, w], i) => {
        if ((i + round) % 3) return; h.change(w, ['bottom', 'right', 'top', 'left'][(i + round) % 4], [0.5, 0.25, -0.25, -0.5][(round * 3 + i) % 4]);
        if (i % 11 === 0) s.push({ do: 'paint', faces: [{ at: h.on(w.side, 0.1, 0.1), toward: F[w.side] }], color: C[(round + i) % 5] });
        if (i % 13 === 0) s.push({ do: 'undo', times: 1 }, { do: 'redo', times: 1 });
    });
    return s;
}
/** 4. Furniture: a kitchen and a dining table, many small groups, copies, turns, and edits in a group. */
export function furniture() {
    const s = [];
    solid(s, 0, 0, 0, 2, 2, 2.9, { name: 'Cabinet', paint: C[4] }); const cab = (i) => [1 + 2 * i, 1, 1.4];
    for (let i = 1; i < 6; i++) s.push({ do: 'move', groups: [cab(0)], by: [2 * i, 0, 0], copy: true });
    for (const inner of [0.15, 0.1]) s.push({ do: 'inset', face: { at: [1, inner === 0.15 ? 0 : 0.06, 1.4], toward: F.front }, distance: inner, inside: cab(0) }, { do: 'push', face: { at: [1, inner === 0.15 ? 0 : 0.06, 1.4], toward: F.front }, distance: -0.06, inside: cab(0) });
    solid(s, 0, -0.1, 2.9, 12, 2.1, 0.12, { name: 'Counter', paint: C[2] });
    solid(s, 20, 10, 2.4, 6, 3, 0.12, { name: 'Table top', paint: C[1] }); solid(s, 20.2, 10.2, 0, 0.25, 0.25, 2.4, { name: 'Leg' });
    for (const by of [[5.35, 0, 0], [0, 2.35, 0], [5.35, 2.35, 0]]) s.push({ do: 'move', groups: [[20.32, 10.32, 1.2]], by, copy: true });
    solid(s, 21, 8, 1.4, 1.5, 1.5, 0.1, { name: 'Seat' }); solid(s, 21, 8, 1.5, 1.5, 0.1, 1.6, { name: 'Back' });
    for (let i = 1; i < 3; i++) for (const c of [[21.75, 8.75, 1.45], [21.75, 8.05, 2.3]]) s.push({ do: 'move', groups: [c], by: [1.8 * i, 0, 0], copy: true });
    for (let round = 0; round < 14; round++) {
        const up = round % 2 ? -0.1 : 0.1;
        s.push({ do: 'push', face: { at: [20.32, 10.32, 2.4 + (round % 2 ? 0.1 : 0)], toward: UP }, distance: up, inside: [20.32, 10.32, 1.2] }, { do: 'move', groups: [[23, 11.5, 2.5]], by: [0, 0, up] });
        s.push({ do: 'move', groups: [[21.75, 8.05 + 0.1 * (round % 2), 2.3]], by: [0, round % 2 ? -0.1 : 0.1, 0] }, { do: 'turn', groups: [cab(5)], about: cab(5), axis: UP, degrees: 90 });
        s.push({ do: 'scale', groups: [[6, 1, 2.96]], about: [0, 0, 2.9], by: [round % 2 ? 0.8 : 1.25, 1, 1] }, { do: 'paint', groups: [[6, 1, 2.96]], color: C[round % 5] });
        s.push({ do: 'push', face: { at: [0.05, 0, 0.05], toward: F.front }, distance: up, inside: cab(0) });
        if (round % 3 === 0) { const x = 30 + round * 2; solid(s, x, 0, 0, 1.5, 1.5, 0.3, {}); s.push({ do: 'circle', on: { at: [x + 0.75, 0.75, 0.3], toward: UP }, center: [0.5, 0.5], radius: 0.25, inside: [x + 0.75, 0.75, 0.15] }, { do: 'push', face: 'last', distance: 5, inside: [x + 0.75, 0.75, 0.15] }, { do: 'move', groups: [[x + 0.75, 0.75, 1]], by: [0, 3, 0], copy: true }); }
        if (round % 4 === 2) s.push({ do: 'undo', times: 4 }, { do: 'redo', times: 2 });
        if (round === 9) s.push({ do: 'erase', groups: [[24.6, 11.5, 2.3]] });
    }
    return s;
}
