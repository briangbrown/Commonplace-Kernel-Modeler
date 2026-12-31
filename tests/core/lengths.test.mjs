// Typed lengths, generated from a seed: what the parser reads today and must go on reading.
// The everyday forms it still refuses or misreads (BUG-13, UX-5) are not here: they come with D013-1.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FT, IN } from './helpers.mjs';
import { createCore } from './seam.mjs';

const { parseLength, formatLength } = await createCore();
const SEED = 20261231,
    EACH = 400;
const UNITS = ['ftin', 'm', 'mm'];

/** A small seeded generator (mulberry32), so that a failure repeats. */
function generator(seed) {
    const next = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    const whole = (from, to) => from + Math.floor(next() * (to - from + 1));
    return { next, whole, pick: (list) => list[whole(0, list.length - 1)] };
}

/** A decimal number as typed, with its value made from whole numbers: `12`, `12.5`, `.5`. */
function decimal({ whole, pick }) {
    const places = whole(0, 3),
        digits = whole(0, 10 ** pick([1, 2, 3, 4, 5]));
    const text = places ? (digits / 10 ** places).toFixed(places) : String(digits);
    return {
        text: places && digits < 10 ** places && pick([true, false]) ? text.slice(1) : text,
        value: digits / 10 ** places,
    };
}
/** A fraction of an inch: `3/8`. */
function fraction({ whole, pick }) {
    const under = pick([2, 3, 4, 8, 16, 32, 64]),
        over = whole(1, under - 1);
    return { text: `${over}/${under}`, value: over / under };
}

// Each form gives a text, its meters, and the unit settings in which it means that.
const FORMS = {
    'a bare number': (g) => {
        const n = decimal(g),
            units = g.pick(UNITS);
        return [n.text, n.value * { ftin: IN, m: 1, mm: 0.001 }[units], units];
    },
    'a number with its unit': (g) => {
        const n = decimal(g),
            unit = g.pick(['mm', 'cm', 'm', 'ft', 'in']);
        return [
            `${n.text}${g.pick(['', ' '])}${g.pick([unit, unit.toUpperCase()])}`,
            n.value * { mm: 0.001, cm: 0.01, m: 1, ft: FT, in: IN }[unit],
        ];
    },
    feet: (g) => {
        const n = decimal(g);
        return [`${n.text}'`, n.value * FT];
    },
    inches: (g) => {
        const n = decimal(g);
        return [`${n.text}"`, n.value * IN];
    },
    'feet and inches': (g) => {
        const f = decimal(g),
            i = decimal(g);
        return [`${f.text}'${g.pick(['', ' '])}${i.text}${g.pick(['', '"'])}`, f.value * FT + i.value * IN];
    },
    'feet, inches and a fraction': (g) => {
        const f = g.whole(0, 900),
            i = g.whole(0, 11),
            p = fraction(g);
        return [`${f}'${g.pick(['', ' '])}${i} ${p.text}${g.pick(['', '"'])}`, f * FT + (i + p.value) * IN];
    },
    'feet and a fraction': (g) => {
        const f = g.whole(0, 900),
            p = fraction(g);
        return [`${f}' ${p.text}"`, f * FT + p.value * IN];
    },
    'inches and a fraction': (g) => {
        const i = g.whole(0, 900),
            p = fraction(g);
        return [`${i} ${p.text}"`, (i + p.value) * IN];
    },
    'a fraction': (g) => {
        const p = fraction(g);
        return [`${p.text}"`, p.value * IN];
    },
    // without the inch mark a fraction is read as inches in every setting, which is right in this one only (BUG-13)
    'a fraction without a mark': (g) => {
        const i = g.whole(0, 90),
            p = fraction(g);
        return [i ? `${i} ${p.text}` : p.text, (i + p.value) * IN, 'ftin'];
    },
};

for (const [form, make] of Object.entries(FORMS)) {
    test(`reads ${EACH} generated lengths written as ${form}`, () => {
        const g = generator(SEED);
        for (let k = 0; k < EACH; k++) {
            const [text, meters, only] = make(g),
                sign = g.pick(['', '', '-', '- ']),
                typed = `${g.pick(['', ' '])}${sign}${text}${g.pick(['', ' '])}`;
            for (const units of only ? [only] : UNITS) {
                const read = parseLength(typed, units);
                assert.ok(
                    read !== null && Math.abs(read - (sign ? -meters : meters)) <= 1e-12 * Math.max(1, meters),
                    `seed ${SEED}, no. ${k}: "${typed}" in ${units} gave ${read}, not ${sign ? -meters : meters}`,
                );
            }
        }
    });
}

test('generated lengths are printed and read back within half of the last digit shown', () => {
    const g = generator(SEED),
        step = { ftin: IN / 16, m: 0.001, mm: 0.0001 };
    for (let k = 0; k < 4 * EACH; k++) {
        const size = 10 ** (g.next() * 7 - 3),
            sign = g.pick([1, -1]); // 1 mm to 10 km
        for (const units of UNITS) {
            // a negative length in millimeters is left out: its decimal is lost today (D013-1)
            const meters = units === 'mm' ? size : sign * size;
            const text = formatLength(meters, units),
                read = parseLength(text, units);
            assert.ok(
                read !== null && Math.abs(read - meters) <= step[units] / 2 + 1e-9,
                `seed ${SEED}, no. ${k}: ${meters} m printed as ${text}, read back as ${read}`,
            );
            assert.equal(formatLength(read, units), text, `seed ${SEED}, no. ${k}`);
        }
    }
});

test('what is not a length is refused', () => {
    const g = generator(SEED),
        refused = (text) => {
            for (const units of UNITS) assert.equal(parseLength(text, units), null, `"${text}" in ${units}`);
        };
    for (const text of [
        '',
        '  ',
        '-',
        '--5',
        "'",
        '"',
        '/',
        '1/',
        '/2',
        '1/0',
        '3\' 1/0"',
        '1.2.3',
        '1.2.3m',
        "5' 3'",
        '5" 3"',
        'NaN',
        'Infinity',
        '1e3',
        '0x10',
    ])
        refused(text);
    for (let k = 0; k < EACH; k++) {
        const n = decimal(g).text;
        refused(`${n}${g.pick([' ', ''])}${g.pick(['wide', 'px', 'q', 'mmm', '%', '#', 'm m', "'''", '*'])}`);
        refused(`${g.pick(['x', 'about ', '=', '<', '$', '@'])}${n}`);
    }
});
