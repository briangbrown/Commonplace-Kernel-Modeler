// What a typed text means: the forms of the findings UX-5 and BUG-13, two sizes at once, and every refusal with its
// words (D013-1). In Node, because nothing here needs the page; lengths.test.mjs generates lengths.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FT, IN } from './helpers.mjs';
import { createCore } from './seam.mjs';

const { typed, formatLength, formatArea, formatVolume } = await createCore();
const UNITS = ['ftin', 'm', 'mm'];
const near = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)));

/** Reads a text that must be accepted. */
function value(kind, text, ...settings) {
    const read = typed[kind](text, ...settings);
    assert.equal(read.refused, undefined, `"${text}" in ${settings}`);
    return read.value;
}
/** What a refusal offers in place of the text. */
const offersOf = (refused) =>
    refused
        .match(/Type(?:, for example,)? (.+)\.$/)[1]
        .replace(/ for (inches|two sizes|one size|one|two)|a decimal such as |,(?= or)/g, '')
        .split(' or ');
/** Reads a text that must be refused, and demands that what the message offers in its place is accepted. */
function refusal(kind, text, ...settings) {
    const { value: read, refused } = typed[kind](text, ...settings);
    assert.equal(read, undefined, `"${text}" in ${settings}`);
    for (const offer of offersOf(refused))
        assert.ok(typed[kind](offer, ...settings).value !== undefined, `${refused} "${offer}"`);
    return refused;
}

/** @type {[string, number][]} Each means the same in every unit setting. */
const SAME = [
    // UX-5: accepted before, and refused before
    [`12'6"`, 12.5 * FT],
    [`5' 3 1/2"`, 63.5 * IN],
    [`5'3`, 63 * IN],
    [`1.5'`, 1.5 * FT],
    ['12ft', 12 * FT],
    ['6 in', 6 * IN],
    ['2.4m', 2.4],
    ['300mm', 0.3],
    [`12'-6"`, 12.5 * FT],
    [`12'-6 1/2"`, 150.5 * IN],
    [`6-1/2"`, 6.5 * IN],
    [`10'+6"`, 10.5 * FT],
    ['12 ft 6 in', 12.5 * FT],
    ['12ft 6in', 12.5 * FT],
    ['12’6”', 12.5 * FT],
    ['2,4m', 2.4],
    ['3m 20cm', 3.2],
    // BUG-13
    [`5'-3 1/2"`, 63.5 * IN],
    ['5 ft 3 in', 63 * IN],
    ['8ft6in', 8.5 * FT],
    ['1/2in', 0.5 * IN],
    ['1 1/2 in', 1.5 * IN],
    ['5’3”', 63 * IN],
    [`5''`, 5 * IN],
    // marks that editors, phones and other keyboards make
    ['12′ 6″', 12.5 * FT],
    ['12‘6“', 12.5 * FT],
    ['6½"', 6.5 * IN],
    ['6-½"', 6.5 * IN],
    ['6–½"', 6.5 * IN],
    [`12'-6-½"`, 150.5 * IN],
    [`5'½"`, 60.5 * IN],
    ['5’ ⅞”', (60 + 7 / 8) * IN],
    ['12’–6”', 12.5 * FT],
    ['−2.4 m', -2.4],
    ['2.4\u00a0m', 2.4],
    // the sign is for the whole, also before a dash that joins
    [`-5'-6"`, -66 * IN],
    [`12'-6`, 12.5 * FT],
    [`5'-3-1/2"`, 63.5 * IN],
    ['12 feet 6 inches', 12.5 * FT],
    ['1 foot 1 inch', 13 * IN],
    ['3M 20CM 5MM', 3.205],
    ['0,125m', 0.125],
    ['1200,5 mm', 1.2005],
];
/** @type {[string, number][]} A bare number, in the unit of the setting. */
const BARE = [
    ['5.', 5],
    ['+5', 5],
    ['2,4', 2.4],
    [',5', 0.5],
    ['-,5', -0.5],
];

test('the everyday forms of UX-5 and BUG-13 are read as written, in every unit setting', () => {
    for (const units of UNITS) {
        for (const [text, meters] of SAME)
            assert.ok(near(value('length', text, units), meters), `"${text}" in ${units}`);
        for (const [text, n] of BARE) {
            const meters = n * { ftin: IN, m: 1, mm: 0.001 }[units];
            assert.ok(near(value('length', text, units), meters), `"${text}" in ${units}`);
        }
    }
});

test('a fraction without a unit is inches in feet and inches, and refused in meters and millimeters', () => {
    for (const [text, inches] of /** @type {[string, number][]} */ ([
        ['1/2', 0.5],
        ['3 1/2', 3.5],
        ['6½', 6.5],
    ])) {
        assert.ok(near(value('length', text, 'ftin'), inches * IN), text);
        for (const units of ['m', 'mm'])
            assert.match(refusal('length', text, units), /^The fraction “.+” needs a unit\./);
    }
    assert.equal(
        refusal('length', '1/2', 'm'),
        'The fraction “1/2” needs a unit. Type 1/2" for inches, or a decimal such as 2.4.',
    );
});

test('a length that could mean two things is refused, with both', () => {
    assert.equal(refusal('length', '1,200', 'm'), '“1,200” has two meanings. Type 1200 or 1.200.');
    assert.equal(refusal('length', '12,500 mm', 'm'), '“12,500 mm” has two meanings. Type 12500 mm or 12.500 mm.');
    for (const text of ['1,200', '12,500mm', `1,200'`, '-9,999'])
        for (const units of UNITS) refusal('length', text, units);
});

test('a number with grouped thousands is refused, and what is offered has the size that it can mean', () => {
    for (const [text, units, message, ...meters] of /** @type {[string, string, string, ...number[]][]} */ ([
        ['1,200', 'mm', 'has two meanings. Type 1200 or 1.200.', 1.2, 0.0012],
        ['1,200mm 1,200mm', 'm', 'cannot be read as a length. Type, for example, 2.4.', 2.4],
        ['1,200m 1,200mm', 'm', 'has two meanings. Type 1200m 1200mm or 1.200m 1.200mm.', 1201.2, 1.2012],
        ['1,000,000', 'mm', 'groups its digits with commas. Type 1000000.', 1000],
        ['1,200,000', 'mm', 'groups its digits with commas. Type 1200000.', 1200],
        ['-1,000,000 mm', 'm', 'groups its digits with commas. Type -1000000 mm.', -1000],
        ['1,200.5', 'mm', 'groups its digits with commas. Type 1200.5.', 1.2005],
        [`1,200 1/2`, 'ftin', 'groups its digits with commas. Type 1200 1/2.', 1200.5 * IN],
        [`1,200 1/2`, 'm', 'needs a unit. Type 1200 1/2" for inches, or a decimal such as 2.4.', 1200.5 * IN, 2.4],
        ['12,345,678 mm', 'm', 'is longer than 10 km, the most that can be typed. Type, for example, 2.4.', 2.4],
        ['1,200,', 'mm', 'cannot be read as a length. Type, for example, 2400.', 2.4],
        ['1,200,00', 'mm', 'cannot be read as a length. Type, for example, 2400.', 2.4],
        ['1.200,000', 'mm', 'cannot be read as a length. Type, for example, 2400.', 2.4],
    ])) {
        const refused = refusal('length', text, units);
        assert.ok(refused.endsWith(`“${text}” ${message}`), refused);
        const read = offersOf(refused).map((offer) => value('length', offer, units));
        assert.ok(read.length === meters.length && read.every((v, i) => near(v, meters[i])), `${refused} gave ${read}`);
    }
});

test('what is no length is refused with an example in the unit of the document', () => {
    const like = { ftin: `12'-6"`, m: '2.4', mm: '2400' };
    for (const units of UNITS) {
        for (const text of [
            ...[
                '12-6',
                '2+3',
                '6:12',
                '[1,2,3]',
                '3m20',
                '20cm 3m',
                '3m 2m',
                `6"5'`,
                `3' 20cm`,
                '5+3"',
                '6 - 1/2"',
                '6 -1/2"',
            ],
            ...[`20',6"`, '3m,20cm', `20',14'`, "8'x10'", '5,', '1.5 1/2', '1/2 1/2"', '5² m', '5x', 'abc', '45 deg'],
        ])
            assert.equal(
                refusal('length', text, units),
                `“${text}” cannot be read as a length. Type, for example, ${like[units]}.`,
            );
        assert.match(refusal('length', '9'.repeat(400), units), /^“9{24}…” cannot be read as a length\./);
        assert.match(refusal('length', '½5"', units), /cannot be read as a length/, 'not 1/25');
    }
});

test('a length of up to 10 km is read, and a longer one refused', () => {
    assert.equal(value('length', '10000', 'm'), 10000);
    assert.equal(
        refusal('length', '9999999999', 'ftin'),
        `“9999999999” is longer than 10 km, the most that can be typed. Type, for example, 12'-6".`,
    );
    for (const text of ['10000.01m', '-10001m']) assert.match(refusal('length', text, 'mm'), /longer than 10 km/);
});

test('a size follows the unit setting, is not zero, and is below zero only where it gives a direction', () => {
    for (const [units, size, like] of /** @type {[string, number, string][]} */ ([
        ['ftin', 5 * IN, `12'-6"`],
        ['m', 5, '2.4'],
        ['mm', 0.005, '2400'],
    ])) {
        const small = (text) => `“${text}” is too small: a size is at least 0.001 mm. Type, for example, ${like}.`;
        assert.ok(near(value('size', '5', units), size), units);
        assert.ok(near(value('size', '−5', units, true), -size), units);
        assert.equal(refusal('size', '−5', units), small('-5'));
        for (const signed of [false, true]) assert.equal(refusal('size', '0.0009mm', units, signed), small('0.0009mm'));
        assert.equal(refusal('size', '−0', units, true), small('-0'));
        assert.ok(near(value('size', '0.0011mm', units), 0.0000011), units);
    }
});

/** @type {[string, string, (number | null)[], boolean?][]} The text, the setting, the sizes, and whether the language has decimal commas. */
const PAIRS = [
    ['8,10', 'm', [8, 10]],
    ['8;10', 'm', [8, 10]],
    ['8x10', 'm', [8, 10]],
    ['8 × 10', 'm', [8, 10]],
    ['2,4;3,5', 'm', [2.4, 3.5]],
    ['2.4;3.5', 'm', [2.4, 3.5]],
    ['2.4, 3.5', 'm', [2.4, 3.5]],
    ['2,4x3', 'm', [2.4, 3]],
    ['1,5m;2m', 'mm', [1.5, 2]],
    [`20',14'`, 'm', [20 * FT, 14 * FT]],
    [`8'x10'`, 'm', [8 * FT, 10 * FT]],
    [`8'-6"x10'`, 'm', [8.5 * FT, 10 * FT]],
    ['8', 'm', [8]],
    ['8;', 'm', [8, null]],
    [',10', 'm', [null, 10]],
    // a language with decimal commas: only a comma beside digits that can be one number has two readings
    ['8;10', 'm', [8, 10], true],
    ['8x10', 'm', [8, 10], true],
    ['2,4;3,5', 'm', [2.4, 3.5], true],
    [`20',14'`, 'm', [20 * FT, 14 * FT], true],
    ['8, 10', 'm', [8, 10], true],
    [';10', 'm', [null, 10], true],
    ['8.10', 'm', [8.1], true],
    ['2.5,3.5', 'm', [2.5, 3.5], true],
    ['1.200,50', 'm', [1.2, 50]],
];
test('two sizes are separated by a semicolon, an x or a comma', () => {
    for (const [text, units, sizes, comma] of PAIRS) {
        const read = value('pair', text, units, comma);
        assert.ok(read.length === sizes.length && read.every((v, i) => near(v, sizes[i])), `"${text}" gave ${read}`);
    }
});

test('two sizes are refused when the text has more than two, one unit, or two readings', () => {
    for (const [text, comma, message] of /** @type {[string, boolean, string][]} */ ([
        ['3,5,2', false, '“3,5,2” has more than two sizes. Type, for example, 2.4x3.5.'],
        ['3,5,2', true, '“3,5,2” has more than two sizes. Type, for example, 2.4x3.5.'],
        ['1;2;3', false, '“1;2;3” has more than two sizes. Type, for example, 2.4x3.5.'],
        ['1,5m', false, 'In “1,5m” only one of two sizes has a unit. Type 1.5m for one size, or 2.4x3.5 for two.'],
        ['1,5m', true, 'In “1,5m” only one of two sizes has a unit. Type 1.5m for one size, or 2.4x3.5 for two.'],
        [`8',10`, false, `In “8',10” only one of two sizes has a unit. Type 2.4x3.5 for two.`],
        [`8x10'`, false, `In “8x10'” only one of two sizes has a unit. Type 2.4x3.5 for two.`],
        ['2.5,3.5m', false, 'In “2.5,3.5m” only one of two sizes has a unit. Type 2.4x3.5 for two.'],
        ['8.5,11"', false, 'In “8.5,11"” only one of two sizes has a unit. Type 2.4x3.5 for two.'],
        [
            '1,200mm',
            false,
            'In “1,200mm” only one of two sizes has a unit. Type 1200mm or 1.200mm for one size, or 2.4x3.5 for two.',
        ],
        ['1.200,50', true, '“1.200,50” has two meanings. Type 1.200;50 for two sizes, or 1200.50 for one.'],
        ['8,10', true, '“8,10” has two meanings. Type 8;10 for two sizes, or 8.10 for one.'],
        [',10', true, '“,10” has two meanings. Type ;10 for two sizes, or .10 for one.'],
        ['1,200;3', false, '“1,200” has two meanings. Type 1200 or 1.200.'],
        ['0;5', false, '“0” is too small: a size is at least 0.001 mm. Type, for example, 2.4x3.5.'],
        ['3,-4', false, '“-4” is too small: a size is at least 0.001 mm. Type, for example, 2.4x3.5.'],
        [',', false, '“,” holds no size. Type, for example, 2.4x3.5.'],
        ['3,wide', false, '“wide” cannot be read as a length. Type, for example, 2.4x3.5.'],
        ['3;20001', false, '“20001” is longer than 10 km, the most that can be typed. Type, for example, 2.4x3.5.'],
    ]))
        assert.equal(refusal('pair', text, 'm', comma), message);
    assert.match(refusal('pair', '3,wide', 'ftin'), /Type, for example, 8'x10'\.$/);
    assert.match(refusal('pair', '3,wide', 'mm'), /Type, for example, 2400x3500\.$/);
});

test('two printed sizes read back, in every language', () => {
    for (const units of UNITS)
        for (const comma of [false, true]) {
            const text = [2.4384, 1.27].map((m) => formatLength(m, units)).join(', ');
            assert.deepEqual(
                value('pair', text, units, comma)
                    .map((m) => formatLength(m, units))
                    .join(', '),
                text,
            );
        }
});

test('a negative length is printed with its decimal, and what rounds to zero without a sign', () => {
    assert.deepEqual(
        [-0.0123, -0.3, -0.00001, 0.01234, 0.00996].map((m) => formatLength(m, 'mm')),
        ['-12.3 mm', '-300 mm', '0 mm', '12.3 mm', '10 mm'],
    );
    assert.deepEqual(
        [-0.00001, -2.4].map((m) => formatLength(m, 'm')),
        ['0.000 m', '-2.400 m'],
    );
    assert.deepEqual(
        [-0.00001, -2.5 * IN].map((m) => formatLength(m, 'ftin')),
        ['0"', '-2 1/2"'],
    );
});

test('an area and a volume are printed in feet, or in meters for both metric settings', () => {
    assert.deepEqual(
        UNITS.map((units) => [formatArea(18 * FT ** 2, units), formatVolume(72 * FT ** 3, units)]),
        [
            ['18.00 ft²', '72.00 ft³'],
            ['1.672 m²', '2.039 m³'],
            ['1.672 m²', '2.039 m³'],
        ],
    );
});

test('an angle or a factor takes a decimal comma, and is refused when part of it would be ignored', () => {
    for (const [text, n] of /** @type {[string, number][]} */ ([
        ['22.5', 22.5],
        ['22,5', 22.5],
        ['−30', -30],
        ['+1.5', 1.5],
        ['.5', 0.5],
        ['90.', 90],
    ]))
        assert.equal(value('number', text), n);
    for (const text of ['1.2.3', '45 deg', '6:12', '1/2', "5'", '-', '--5', '1,200', '9'.repeat(400)])
        refusal('number', text);
});
