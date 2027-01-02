// What the kernel refuses, in Plumbline's codes (D003, ADR-0018 D3, ADR-0028). tests/contract.test.mjs proves the table
// complete: a code that a new kernel release brings fails the upgrade until it has a place here.
//
// Two kernel codes share one of ours when the user does the same next. A code is never renamed and never used again for
// something else; the names of its values may only grow (D009).
import type { RefusalCode } from '@commonplace-technologies/kernel';
import type { Notice, Refusal } from '../../base/index.ts';

/**
 * The adapter's edits, and the kernel verbs that each runs. Nothing runs `drawBox`, `sweepProfile` and `applyMatrix` yet
 * (D003-7): the sample, Follow Me and `bake` call those verbs themselves, and a refusal there has no code.
 */
export const EDITS = {
    drawLine: ['draw.line'],
    drawRectangle: ['draw.rectangle'],
    drawCircle: ['draw.circle'],
    drawArc: ['draw.arcTwoPoint'],
    drawBox: ['draw.cuboid'],
    pushFace: ['offset'],
    insetFace: ['offset'],
    sweepProfile: ['sweep'],
    transform: ['transformEntities'],
    applyMatrix: ['transformEntities', 'move'],
    erase: ['erase'],
    combine: ['unite', 'subtract', 'intersect', 'insert'],
} as const;
export type EditName = keyof typeof EDITS;
export type Verb = (typeof EDITS)[EditName][number];

export interface Row {
    readonly kind: Refusal['kind'];
    /** The kernel's codes that mean this. */
    readonly from: readonly RefusalCode<Verb>[];
    /** Only from these edits or verbs. Such a row goes before one that names the same kernel code for all. */
    readonly only?: readonly (EditName | Verb)[];
    /**
     * The values that it can carry, each of which can be missing, with their kinds in D009. Those of the operands come from
     * the edit itself, which hands none over yet (D003-7), `stops` and `limit` from the kernel.
     */
    readonly data?: Readonly<Record<string, 'length' | 'lengths'>>;
}

export const REFUSALS = {
    // The call is wrong, and not the model: the tools never ask for this, a script can.
    'geometry.invalid-operands': {
        kind: 'input',
        from: [
            'invalid-operands',
            'unsupported-geometry',
            'zero-normal',
            'not-rigid',
            'not-affine',
            'not-a-rectangle',
            'non-planar-base',
            'rim-off-plane',
            'invalid-sweep',
            'start-off-plane',
            'full-turn',
            'normal-off-host',
            'center-off-host',
            'not-a-ruled-host',
            'nothing-to-transform',
            'nothing-to-offset',
            'mixed-selection',
            'not-a-chain',
        ],
    },
    'geometry.same-solid': { kind: 'input', from: ['same-operand'] },
    'geometry.entity-gone': {
        kind: 'stale',
        from: ['unknown-face', 'unknown-edge', 'unknown-vertex', 'unknown-entity', 'face-not-in-mesh'],
    },
    'geometry.still-loading': { kind: 'unavailable', from: ['loading'] },
    'geometry.not-loaded': { kind: 'unavailable', from: ['load-failed'] },
    // The kernel failed, or was asked in a way that this code rules out.
    'geometry.kernel-fault': { kind: 'fault', from: ['threw', 'not-committed', 'read-only-context'] },

    // Any edit
    'geometry.cannot-build': { kind: 'geometry', from: ['cannot-build'] },
    // The kernel's check took the result back. A move across a whole solid ends here, so it is no fault.
    'geometry.would-be-invalid': { kind: 'geometry', from: ['postcondition-refused'] },
    'geometry.distance-too-small': {
        kind: 'geometry',
        from: ['zero-distance', 'removes-solid'],
        data: { distance: 'length' },
    },
    'geometry.pinched': { kind: 'geometry', from: ['non-manifold', 'non-manifold-result'] },
    'geometry.solid-crosses-itself': { kind: 'geometry', from: ['self-crossing-solid', 'invalid-solid'] },
    'geometry.face-without-area': { kind: 'geometry', from: ['degenerate-face'] },

    // Drawing
    'geometry.too-small': {
        kind: 'geometry',
        from: [
            'zero-length-segment',
            'degenerate-rectangle',
            'degenerate-base',
            'degenerate-height',
            'radius-too-small',
            'invalid-radius',
            'zero-radius',
            'zero-chord',
            'zero-sweep',
        ],
    },
    'geometry.arc-is-straight': { kind: 'geometry', from: ['collinear-points'] },
    'geometry.line-fits-no-face': { kind: 'geometry', from: ['edge-unplaceable'] },
    'geometry.leaves-face': {
        kind: 'geometry',
        from: ['exits-host-face', 'crosses-edge', 'wraps-band', 'past-cut-locus', 'decal-too-wide-for-straight-cut'],
    },
    'geometry.curved-face-takes-no-drawing': {
        kind: 'geometry',
        from: [
            'unsupported-host',
            'host-kind-unsupported',
            'non-developable-host',
            'development-deferred',
            'promote-region-unsupported',
            'degenerate-host',
            'geodesic-unconverged',
            'bump-unsupported',
            'through-cut-unsupported',
            'stretch-unsupported',
        ],
    },
    'geometry.circle-past-curve': {
        kind: 'geometry',
        from: ['past-center'],
        only: ['draw.circle', 'draw.arcTwoPoint'],
    },

    // Push and inset
    'geometry.too-far': {
        kind: 'geometry',
        from: ['too-far', 'past-center', 'reaches-far-wall', 'through-unsupported', 'boundary-would-change'],
        data: { distance: 'length', limit: 'length', stops: 'lengths' },
    },
    'geometry.inset-too-deep': {
        kind: 'geometry',
        from: ['too-far'],
        only: ['insetFace'],
        data: { distance: 'length', limit: 'length' },
    },
    'geometry.inset-needs-flat-face': { kind: 'geometry', from: ['inset-not-flat'] },
    'geometry.outset-leaves-solid': { kind: 'geometry', from: ['outset-off-face'] },
    // The opposite wall of a hollow stands in the way. Resizing the hollow is what helps, and a user can do that.
    'geometry.crosses-hollow': { kind: 'geometry', from: ['through-void-wall'], data: { distance: 'length' } },
    'geometry.meets-wall': { kind: 'geometry', from: ['meets-wall'], data: { distance: 'length' } },
    'geometry.undercuts': { kind: 'geometry', from: ['undercuts'] },
    'geometry.curved-face-cannot-move': {
        kind: 'geometry',
        from: [
            'curved-pull-unsupported',
            'cannot-slant',
            'surface-cannot-offset',
            'boundary-unsupported',
            'edge-between-curved-faces',
            'not-in-build',
        ],
    },

    // Move, Rotate and Scale
    'geometry.unchanged': { kind: 'geometry', from: ['no-change'] },
    'geometry.flattened': { kind: 'geometry', from: ['degenerate-matrix'] },
    'geometry.cannot-mirror': { kind: 'geometry', from: ['reflects'] }, // D010-9 asks for a code of its own
    'geometry.out-of-range': { kind: 'geometry', from: ['too-far'], only: ['transformEntities'] },
    'geometry.would-collapse': { kind: 'geometry', from: ['face-inverts', 'edge-collapses'] },
    'geometry.curve-would-stretch': { kind: 'geometry', from: ['would-stretch', 'face-kind-invariant'] },
    'geometry.neighbors-cannot-follow': {
        kind: 'geometry',
        from: ['needs-new-edge', 'ill-conditioned', 'over-constrained', 'curved-neighbor', 'holed-face', 'cannot-fold'],
    },

    // Follow Me
    'geometry.path-not-one-run': { kind: 'geometry', from: ['path-not-a-wire', 'path-not-open-chain'] },
    'geometry.path-folds-back': { kind: 'geometry', from: ['path-folds-back'] },
    'geometry.path-not-followed': { kind: 'geometry', from: ['path-curve-kind', 'translation-path'] },
    'geometry.path-too-tight': { kind: 'geometry', from: ['walls-fold-flat'] },

    // Union, Subtract and Intersect
    'geometry.nothing-left': { kind: 'geometry', from: ['empty-result'] },
    'geometry.solids-apart': { kind: 'geometry', from: ['disjoint'] },
    'geometry.not-a-solid': { kind: 'geometry', from: ['unsupported-input', 'inverted-operand'] },
    'geometry.not-combined': {
        kind: 'geometry',
        from: ['numerical-failure', 'exact-refused', 'tolerance-over-cap', 'coincidence-contradicts'],
    },
} satisfies Record<`geometry.${string}`, Row>;
export type GeometryCode = keyof typeof REFUSALS;

const ROWS = Object.entries(REFUSALS) as [GeometryCode, Row][];

/**
 * A code that the table does not have. It is no row, and the catalog has no text for it: so the user reads the kernel's own
 * sentence, as D009 asks. Its kind is the kernel's.
 */
export const UNLISTED = 'geometry.unlisted';
const KINDS: Readonly<Record<string, Refusal['kind']>> = {
    operands: 'input',
    reference: 'stale',
    geometry: 'geometry',
    loading: 'unavailable',
    internal: 'fault',
};

/** The rows for a kernel code that a verb of an edit gave: one, or none for a code that is not in the table. */
export function rowsFor(edit: EditName, verb: string, code: string): GeometryCode[] {
    const rows = ROWS.filter(([, { from }]) => (from as readonly string[]).includes(code)),
        own = rows.filter(([, { only }]) => only?.some((name) => name === edit || name === verb));
    return (own.length ? own : rows.filter(([, { only }]) => !only)).map(([name]) => name);
}

/**
 * The largest distance that works, where the kernel has it only in its sentence. Only `offset` writes its numbers plainly:
 * the others write them as the browser's language does, 10.000.000 or 0,001, so nothing is read from them.
 */
const LIMIT = /The most this face allows is about (\d[\d.e+-]*\d|\d)(?=[ .]|$)/;

/** What the kernel answers when it refuses, as far as it is read here. */
export interface KernelError {
    readonly code: string;
    readonly message: string;
    readonly kind?: string;
    readonly stops?: readonly number[];
    readonly cause?: string;
}

/**
 * A refusal of the kernel in our terms. `given` are values of the edit's own operands, in meters and radians. Nothing in
 * the application passes them yet: the named edits of D003-7 will, and until then no refusal has a `distance`.
 */
export function refusalOf(
    edit: EditName,
    verb: string,
    error: KernelError,
    given: Record<string, unknown> = {},
): Refusal {
    const { code, message, kind = 'geometry', stops, cause } = error,
        name = rowsFor(edit, verb, code)[0],
        row: Pick<Row, 'kind' | 'data'> = name ? REFUSALS[name] : { kind: KINDS[kind] ?? 'geometry' },
        limit = stops?.length ? Math.abs(stops[0]) : Number(row.data?.limit && message.match(LIMIT)?.[1]);
    const values = { ...given, ...(stops && { stops: [...stops] }), ...(limit > 0 && { limit }) };
    return {
        code: name ?? UNLISTED,
        kind: row.kind,
        data: Object.fromEntries(Object.entries(values).filter(([key]) => row.data && key in row.data)),
        kernel: { verb, code, message, ...(cause && { cause }) },
    };
}

const LEVELS: Readonly<Record<string, Notice['level']>> = { status: 'info', warning: 'warning', error: 'error' };
/** The notices in use. The kernel publishes no list of them, so a test cannot prove this one complete. */
const NOTICES: Readonly<Record<string, string>> = {
    'point-touch': 'geometry.outline-touches-corner',
    'other-coarser': 'geometry.other-solid-coarser',
    'imprint.not-cut': 'geometry.crossing-not-cut',
    'postcondition-skipped': 'geometry.not-checked', // D009 shows it, and checks the model later
};
/** What the kernel has to say about an edit that it made or refused, as far as it is read here. */
export interface KernelNotice {
    readonly code: string;
    readonly level: string;
    readonly message: string;
}
/** A notice of the kernel in our terms. One that is not in the list keeps the kernel's own words. */
export function noticeOf(verb: string, { code, level, message }: KernelNotice): Notice {
    return {
        code: NOTICES[code] ?? UNLISTED,
        level: LEVELS[level] ?? 'warning',
        data: {},
        kernel: { verb, code, message },
    };
}
