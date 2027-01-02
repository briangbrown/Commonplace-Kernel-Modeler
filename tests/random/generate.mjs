// Builds a sequence of edits from a seed, as plain data (D005). It never looks at the model: it plans where things
// stand, so the same seed gives the same sequence whatever the application does with it. Lengths are in feet.
//
// A step names what it acts on by its place, never by an id: a face by a point and the direction it looks,
// an edge by a point on it, a group by a point inside it. So a step means the same when the steps before it are
// left out, and when nothing is there any more it is refused. steps.mjs says how each step is made.
import { generator, UP } from '../core/helpers.mjs';

export const SHORTEST = 18,
    LONGEST = 32; // less than the 48 edits that the undo list holds

const COLORS = ['#336699', '#339933', '#993333', '#c96f4a', null];
const SIDES = {
    front: [0, -1, 0],
    back: [0, 1, 0],
    left: [-1, 0, 0],
    right: [1, 0, 0],
};

/**
 * What the plan knows of a thing: a level outline that was pushed up, loose in the model or in a group of its own.
 * `wall` is the thickness of its walls when it is a ring, and `h` is 0 while it is flat.
 * @typedef {{ x: number, y: number, z: number, w: number, d: number, h: number, wall?: number, group?: boolean }} Thing
 */

const round = (v) => Math.round(v * 1e4) / 1e4;
const middle = (t) => [round(t.x + t.w / 2), round(t.y + t.d / 2), round(t.z + t.h / 2)];
/** A point inside a group: in its first wall, if it has walls. */
const within = (t) => (t.wall ? [round(t.x + t.wall / 2), round(t.y + t.d / 2), round(t.z + t.h / 2)] : middle(t));
const top = (t) => ({ at: [within(t)[0], round(t.y + t.d / 2), round(t.z + t.h)], toward: UP });
function side(t, name) {
    const toward = SIDES[name],
        [x, y, z] = middle(t);
    return { at: [round(x + (toward[0] * t.w) / 2), round(y + (toward[1] * t.d) / 2), z], toward };
}

class Plan {
    /** @type {any[]} */
    steps = [];
    /** @type {Thing[]} */
    things = [];
    /** The things before each step, for the steps that are undone. @type {string[]} */
    past = [];
    constructor(seed) {
        this.g = generator(seed);
    }
    add(...steps) {
        for (const step of steps) {
            this.past.push(JSON.stringify(this.things));
            this.steps.push(step);
        }
    }
    /** A size in half feet. */
    size(from, to) {
        return this.g.whole(from * 2, to * 2) / 2;
    }
    chance(share) {
        return this.g.next() < share;
    }
    loose() {
        return this.g.pick(this.things.filter((t) => !t.group && t.h > 0));
    }
    group() {
        return this.g.pick(this.things.filter((t) => t.group));
    }
    side(t) {
        return side(t, this.g.pick(Object.keys(SIDES)));
    }
    /** Ground for a new thing: free most of the time, and else wherever it falls. */
    site() {
        const w = this.size(3, 10),
            d = this.size(3, 10);
        const taken = (x, y) =>
            this.things.some((t) => x < t.x + t.w + 1 && t.x < x + w + 1 && y < t.y + t.d + 1 && t.y < y + d + 1);
        let x = 0,
            y = 0;
        for (let i = 0; i < 20; i++) {
            [x, y] = [this.g.whole(0, 20) * 2, this.g.whole(0, 12) * 2];
            if (this.chance(0.1) || !taken(x, y)) break;
        }
        return { x, y, z: 0, w, d, h: 0 };
    }
    /** Pushes what was just drawn up from the ground. */
    raise(t, on = { ...top(t) }) {
        const h = this.size(2, 9);
        this.add({ do: 'push', face: on, distance: h });
        t.h = h;
        this.things.push(t);
        if (this.chance(0.25)) {
            t.h = this.size(2, 9);
            this.add({ do: 'correct', distance: t.h });
        }
    }
}

const outline = ({ x, y, z, w, d }) => [
    [x, y, z],
    [x + w, y, z],
    [x + w, y + d, z],
    [x, y + d, z],
];
/** Two places on a face, as shares of its width and height, an eighth apart at least. */
function spot({ g }, reach = 7) {
    const [u, v] = [g.whole(0, reach - 1), g.whole(0, reach - 1)];
    return { from: [u / 8, v / 8], to: [g.whole(u + 1, reach) / 8, g.whole(v + 1, reach) / 8] };
}

// ── What a sequence is made of. Each adds one or more steps. `for` says what it needs: a loose solid, a group or nothing. ──

const PHRASES = {
    box: {
        weight: 5,
        make(p) {
            const t = p.site();
            p.add({ do: 'rectangle', corners: outline(t) });
            p.raise(t);
        },
    },
    walls: {
        weight: 5,
        make(p) {
            const t = { ...p.site(), wall: 0.5 };
            p.add(
                { do: 'rectangle', corners: outline(t) },
                { do: 'inset', face: { at: middle(t), toward: UP }, distance: t.wall },
            );
            p.raise(t);
        },
    },
    // the other parts stay beside the solid, and some of them are pulled too (ADR-0050)
    'a part of a divided outline': {
        weight: 2,
        make(p) {
            const t = p.site(),
                [x, y] = [t.x + t.w / 2, t.y + t.d / 2],
                part = { ...t, w: t.w / 2 };
            p.add({ do: 'rectangle', corners: outline(t) });
            p.add({
                do: 'line',
                points: [
                    [x, t.y, 0],
                    [x, t.y + t.d, 0],
                ],
            });
            if (p.chance(0.5)) {
                p.add({
                    do: 'line',
                    points: [
                        [t.x, y, 0],
                        [t.x + t.w, y, 0],
                    ],
                });
                part.d = t.d / 2;
            }
            p.raise(part);
            const others = [
                { ...part, x },
                { ...part, y },
                { ...part, x, y },
            ];
            for (const other of part.d < t.d ? others : others.slice(0, 1))
                if (p.chance(0.6))
                    p.add({
                        do: 'push',
                        face: top({ ...other, h: 0 }),
                        distance: p.chance(0.4) ? part.h : p.size(1, 9),
                    });
        },
    },
    'an outline with a corner cut off': {
        weight: 2,
        make(p) {
            const t = p.site(),
                [a, b, c, d] = outline(t),
                cut = [
                    [t.x + t.w, t.y + t.d / 2, 0],
                    [t.x + t.w / 2, t.y + t.d, 0],
                ];
            const points = p.chance(0.5)
                ? [a, b, ...cut, d]
                : [a, b, cut[0], [t.x + t.w / 2, t.y + t.d / 2, 0], cut[1], d];
            p.add({ do: 'line', points: p.chance(0.2) ? [a, b, c] : points, closed: true });
            p.raise(t, { at: [t.x + t.w / 4, t.y + t.d / 4, 0], toward: UP });
        },
    },
    'an outline with an arc': {
        weight: 2,
        make(p) {
            const t = p.site(),
                [a, b, c, d] = outline(t);
            p.add(
                { do: 'line', points: [d, a, b, c] },
                { do: 'arc', start: c, end: d, bulge: [t.x + t.w / 2, t.y + t.d + p.size(0.5, 2), 0] },
            );
            p.raise(t);
        },
    },
    cylinder: {
        weight: 2,
        make(p) {
            const t = p.site();
            t.w = t.d = Math.min(t.w, t.d);
            p.add({ do: 'circle', center: middle(t), radius: t.w / 2, normal: UP });
            p.raise(t);
        },
    },

    opening: {
        weight: 7,
        for: 'loose',
        make(p, t) {
            const inside = t.group ? { inside: within(t) } : {};
            const on = p.side(t);
            p.add(
                p.chance(0.75)
                    ? { do: 'rectangle', on, ...spot(p), ...inside }
                    : { do: 'circle', on, center: [p.g.whole(2, 6) / 8, p.g.whole(3, 5) / 8], radius: 0.2, ...inside },
                { do: 'push', face: 'last', distance: -(t.wall ?? p.g.pick([0.5, 1, t.w])), ...inside },
            );
        },
    },
    // a finished opening, or what stands out of a side: it is copied, and then one of them may be taken away (D016-6)
    'repeat an opening': {
        weight: 3,
        for: 'loose',
        make(p, t) {
            const inside = t.group ? { inside: within(t) } : {},
                on = p.side(t),
                by = p.g.pick([0.5, 1, 2, -1]);
            p.add(
                { do: 'rectangle', on, ...spot(p, 5), ...inside },
                { do: 'push', face: 'last', distance: p.g.pick([-(t.wall ?? t.w), -0.25, 0.5]), ...inside },
                { do: 'move', opening: true, by: on.toward[0] ? [0, by, 0] : [by, 0, 0], copy: true, ...inside },
            );
            if (p.chance(0.4)) p.add({ do: 'count', times: p.g.whole(2, 4), divide: p.chance(0.3), ...inside });
            if (p.chance(0.6)) p.add({ do: 'erase', opening: true, ...inside });
        },
    },
    'push or pull a face': {
        weight: 4,
        for: 'loose',
        make(p, t) {
            const inside = t.group ? { inside: within(t) } : {};
            const face = p.chance(0.5) ? top(t) : p.side(t);
            p.add({ do: 'push', face, distance: p.g.pick([-1, -0.5, 0.5, 1, 2]), ...inside });
            if (p.chance(0.4)) p.add({ do: 'correct', distance: p.g.pick([-1.5, 0.25, 1.5]), ...inside });
        },
    },
    'raise a half of the top': {
        weight: 3,
        for: 'loose',
        make(p, t) {
            const inside = t.group ? { inside: within(t) } : {},
                on = top(t),
                across = p.chance(0.5);
            p.add(
                { do: 'line', on, from: across ? [0.5, 0] : [0, 0.5], to: across ? [0.5, 1] : [1, 0.5], ...inside },
                p.chance(0.5)
                    ? { do: 'move', edges: [middle({ ...t, z: t.z + t.h, h: 0 })], by: [0, 0, p.size(1, 3)], ...inside }
                    : { do: 'push', face: on, distance: p.g.pick([-1, 1, 2]), ...inside },
            );
        },
    },
    'inset the top': {
        weight: 2,
        for: 'loose',
        make(p, t) {
            const face = { at: middle({ ...t, z: t.z + t.h, h: 0 }), toward: UP };
            p.add({ do: 'inset', face, distance: 0.5 }, { do: 'push', face, distance: p.g.pick([-1, 1]) });
        },
    },
    'move a face': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            p.add({ do: 'move', faces: [p.side(t)], by: [p.g.whole(-1, 1), p.g.whole(-1, 1), p.g.pick([0, 0, 1])] });
        },
    },
    'copy a face': {
        weight: 1,
        for: 'loose',
        make: (p, t) => p.add({ do: 'move', faces: [p.side(t)], by: [0, 0, p.g.pick([12, 12, t.h])], copy: true }),
    },
    // the copies can lie over each other, over an edge, and where others were drawn (D016-6)
    'copy a window': {
        weight: 4,
        for: 'loose',
        make(p, t) {
            const inside = t.group ? { inside: within(t) } : {},
                on = p.side(t),
                along = on.toward[0] ? [0, p.g.pick([-1, 0.5, 1, 2]), 0] : [p.g.pick([-1, 0.5, 1, 2]), 0, 0];
            p.add(
                p.chance(0.75)
                    ? { do: 'rectangle', on, ...spot(p), ...inside }
                    : { do: 'circle', on, center: [p.g.whole(2, 6) / 8, p.g.whole(3, 5) / 8], radius: 0.2, ...inside },
                { do: 'move', faces: ['last'], by: p.chance(0.7) ? along : [0, 0, 1], copy: true, ...inside },
            );
            for (let i = p.g.whole(0, 2); i > 0; i--)
                p.add({ do: 'count', times: p.g.whole(2, 5), divide: p.chance(0.3), ...inside });
            if (p.chance(0.7)) p.add({ do: 'push', face: 'last', distance: -p.g.pick([0.5, 1, t.w]), ...inside });
        },
    },
    'copy a whole box': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            p.add({ do: 'move', connectedTo: top(t), by: [p.g.pick([t.w, 12, 1]), 0, 0], copy: true });
            if (p.chance(0.5)) p.add({ do: 'count', times: p.g.whole(2, 4), divide: false });
        },
    },
    // a shape that was drawn beside is moved or copied onto the top, or to the ground at the foot of a side
    'lay a shape on a solid': {
        weight: 3,
        for: 'loose',
        make(p, t) {
            const [w, d] = [p.size(1, 3), p.size(1, 3)],
                at = [t.x + p.size(-1, 4), t.y + p.size(-1, 4)],
                from = { x: 60, y: 0, z: 0, w, d, h: 0 };
            p.add(
                { do: 'rectangle', corners: outline(from) },
                {
                    do: 'move',
                    faces: [top(from)],
                    by: [at[0] - 60, at[1], p.chance(0.7) ? t.z + t.h : 0],
                    copy: p.chance(0.4),
                },
            );
            if (p.chance(0.5)) p.add({ do: 'push', face: 'last', distance: p.g.pick([-1, 1, -t.h]) });
        },
    },
    'copy a line': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            const on = p.chance(0.5) ? top(t) : p.side(t),
                line = on.toward[2] ? middle({ ...t, z: t.z + t.h, h: 0 }) : on.at;
            p.add(
                { do: 'line', on, from: [0.5, 0], to: [0.5, 1] },
                { do: 'move', edges: [line], by: on.toward[0] ? [0, 0.5, 0] : [0.5, 0, 0], copy: true },
            );
            if (p.chance(0.6)) p.add({ do: 'count', times: p.g.whole(2, 6), divide: false });
        },
    },
    paint: {
        weight: 3,
        for: 'loose',
        make(p, t) {
            p.add({ do: 'paint', faces: [top(t), p.side(t)], color: p.g.pick(COLORS) });
        },
    },
    'make a group': {
        weight: 9,
        for: 'loose',
        make(p, t) {
            p.add({ do: 'makeGroup', connectedTo: top(t) });
            t.group = true;
        },
    },
    'erase a face or an edge': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            const face = p.side(t);
            p.add(
                p.chance(0.5)
                    ? { do: 'erase', faces: [face], outline: p.chance(0.5) }
                    : { do: 'erase', edges: [[...face.at.slice(0, 2), t.z + t.h]] },
            );
        },
    },
    'group a line': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            p.add({ do: 'makeGroup', edges: [[...p.side(t).at.slice(0, 2), t.z + t.h]] });
        },
    },
    'take back a shape': {
        weight: 3,
        for: 'loose',
        make(p, t) {
            p.add(
                { do: 'rectangle', on: p.chance(0.3) ? top(t) : p.side(t), ...spot(p, 8) },
                { do: 'erase', faces: ['last'], outline: true },
            );
        },
    },

    'edit in a group': {
        weight: 7,
        for: 'group',
        make(p, t) {
            PHRASES[p.g.pick(['opening', 'opening', 'push or pull a face', 'raise a half of the top'])].make(p, t);
        },
    },
    'copy a group': {
        weight: 6,
        for: 'group',
        make(p, t) {
            const by = [p.g.whole(-6, 6) * 2, p.g.whole(-6, 6) * 2, p.g.pick([0, 0, 0, 1, 12])];
            p.add({ do: 'move', groups: [within(t)], by, copy: true });
            p.things.push({ ...t, x: t.x + by[0], y: t.y + by[1], z: t.z + by[2] });
        },
    },
    'move a group': {
        weight: 2,
        for: 'group',
        make(p, t) {
            const by = [p.size(-3, 3), p.size(-3, 3), p.g.pick([0, 0, 1])];
            p.add({ do: 'move', groups: [within(t)], by });
            t.x += by[0];
            t.y += by[1];
            t.z += by[2];
        },
    },
    'turn a group': {
        weight: 2,
        for: 'group',
        make(p, t) {
            const degrees = p.g.pick([30, 45, 90, 180]);
            p.add({ do: 'turn', groups: [within(t)], about: middle(t), axis: UP, degrees, copy: p.chance(0.3) });
        },
    },
    'scale a group': {
        weight: 2,
        for: 'group',
        make(p, t) {
            const by = [p.g.pick([0.5, 1, 1.25, 2]), p.g.pick([1, 1.5]), p.g.pick([1, 1, 0.75])];
            p.add({ do: 'scale', groups: [within(t)], about: [t.x, t.y, t.z], by });
            t.w *= by[0];
            t.d *= by[1];
            t.h *= by[2];
        },
    },
    // two copies, or two groups moved into each other
    combine: {
        weight: 6,
        for: 'group',
        make(p, t) {
            const kind = p.g.pick(['unite', 'subtract', 'intersect']),
                by = [round(t.w / 2), round(t.d / 4), p.g.pick([0, 0, 0.5])];
            p.add({ do: 'move', groups: [within(t)], by, copy: true });
            const [x, y, z] = within(t),
                other = [round(x + by[0]), round(y + by[1]), round(z + by[2])];
            p.add({ do: 'boolean', kind, group: [x, y, z], with: other });
        },
    },
    'make a group unique': {
        weight: 2,
        for: 'group',
        make: (p, t) => p.add({ do: 'makeUnique', group: within(t) }),
    },
    rename: {
        weight: 1,
        for: 'group',
        make: (p, t) => p.add({ do: 'rename', group: within(t), name: `Part ${p.g.whole(1, 99)}` }),
    },
    explode: {
        weight: 3,
        for: 'group',
        make(p, t) {
            p.add({ do: 'explode', group: within(t) });
            t.group = false;
        },
    },
    'paint a group': {
        weight: 1,
        for: 'group',
        make: (p, t) => p.add({ do: 'paint', groups: [within(t)], color: p.g.pick(COLORS) }),
    },
    'erase a group': {
        weight: 1,
        for: 'group',
        make(p, t) {
            p.add({ do: 'erase', groups: [within(t)] });
            p.things.splice(p.things.indexOf(t), 1);
        },
    },

    // a molding around the outline of a face, or along two edges
    'follow me': {
        weight: 3,
        make(p) {
            const t = p.site(),
                s = p.g.pick([0.5, 1]),
                [a, b, c] = outline(t),
                around = p.chance(0.6),
                x = around ? t.x + t.w / 2 : t.x; // in the middle of the first edge, or at its start
            p.add(
                around ? { do: 'rectangle', corners: outline(t) } : { do: 'line', points: [a, b, c] },
                {
                    do: 'line',
                    points: [
                        [x, t.y, 0],
                        [x, t.y, s],
                        [x, t.y - s, s],
                        [x, t.y - s, 0],
                    ],
                    closed: true,
                },
                {
                    do: 'followMe',
                    path: around
                        ? { around: { at: middle(t), toward: UP } }
                        : {
                              along: [
                                  [t.x + t.w / 4, t.y, 0],
                                  [t.x + t.w, t.y + t.d / 2, 0],
                              ],
                          },
                    profile: { at: [x, t.y - s / 2, s / 2], toward: [1, 0, 0] },
                },
            );
            p.things.push({ ...t, y: t.y - s, d: s, h: s });
        },
    },
    'undo, and mostly redo': {
        weight: 6,
        make(p) {
            const times = p.g.whole(1, 4);
            p.things = JSON.parse(p.past.at(-times) ?? '[]');
            const now = JSON.stringify(p.things);
            p.add({ do: 'undo', times });
            if (p.chance(0.6)) p.add({ do: 'redo', times: p.g.whole(1, times) });
            p.things = JSON.parse(now);
        },
    },
    'save and open': { weight: 1, make: (p) => p.add({ do: 'reopen' }) },

    // Edits that are refused at the first step, or after it.
    'push by nothing': {
        weight: 1,
        for: 'loose',
        make: (p, t) => p.add({ do: p.chance(0.5) ? 'correct' : 'push', face: top(t), distance: 1e-6 }),
    },
    'walls of no height': {
        weight: 1,
        make(p) {
            const t = p.site(),
                face = { at: [t.x + 0.25, t.y + t.d / 2, 0], toward: UP };
            p.add(
                { do: 'rectangle', corners: outline(t) },
                { do: 'inset', face, distance: 0.5 },
                { do: 'push', face, distance: 1e-6 },
            );
        },
    },
    'flatten a group, alone or with a face': {
        weight: 1,
        for: 'loose',
        make(p, t) {
            const group = p.group();
            if (group)
                p.add({
                    do: 'scale',
                    groups: [within(group)],
                    faces: p.chance(0.5) ? [p.side(t)] : [],
                    about: [t.x, t.y, 0],
                    by: [1, 1, 0],
                });
        },
    },
    'intersect a copy with nothing': {
        weight: 1,
        for: 'group',
        make(p, t) {
            const [x, y, z] = within(t);
            p.add(
                { do: 'move', groups: [[x, y, z]], by: [0, 0, 40], copy: true },
                { do: 'boolean', kind: 'intersect', group: [x, y, z], with: [x, y, z + 40] },
            );
        },
    },
    'close an outline that is not flat': {
        weight: 1,
        make(p) {
            const [a, b, c, d] = outline(p.site());
            const points = [a, b, c, [d[0], d[1], p.g.pick([0, 0, 2])]];
            p.add({ do: 'line', points }, { do: 'closeChain', points });
        },
    },
};

/** One phrase, by its weight, among those whose need the plan can meet. */
function choose(plan) {
    const things = { loose: plan.loose(), group: plan.group() };
    const possible = Object.values(PHRASES).filter((f) => !('for' in f) || things[f.for]);
    // each stands in the row as often as it weighs
    const row = possible.flatMap((f) => Array(f.weight).fill(f)),
        phrase = plan.g.pick(row);
    phrase.make(plan, 'for' in phrase ? things[phrase.for] : undefined);
}

/** The steps that belong to a seed, always the same. */
export function generate(seed) {
    const plan = new Plan(seed),
        length = plan.g.whole(SHORTEST, LONGEST);
    PHRASES[plan.g.pick(['box', 'walls'])].make(plan);
    PHRASES.opening.make(plan, plan.things[0]);
    while (plan.steps.length < length) choose(plan);
    return plan.steps.slice(0, length);
}
