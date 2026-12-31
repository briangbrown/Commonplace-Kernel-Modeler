// The codes each verb the application commits with may refuse with, as kernel 0.2.0 lists them.
// A code that comes or goes in an upgrade fails here by name. Look at what Plumbline does with it, then change the list.
import { equal } from './check.mjs';

const EVERY_VERB = [
    'cannot-build', 'invalid-operands', 'load-failed', 'loading', 'not-committed', 'postcondition-refused',
    'read-only-context', 'threw', 'unsupported-geometry', 'zero-distance',
];
const OF_ITS_OWN = {
    'draw.line': [
        'edge-unplaceable', 'non-manifold', 'not-a-ruled-host', 'unknown-face', 'zero-length-segment',
    ],
    'draw.rectangle': [
        'degenerate-rectangle', 'edge-unplaceable', 'non-manifold', 'not-a-rectangle',
    ],
    'draw.circle': [
        'bump-unsupported', 'center-off-host', 'crosses-edge', 'decal-too-wide-for-straight-cut', 'degenerate-face',
        'degenerate-host', 'development-deferred', 'edge-unplaceable', 'exits-host-face', 'face-not-in-mesh',
        'geodesic-unconverged', 'host-kind-unsupported', 'invalid-radius', 'non-developable-host', 'non-manifold',
        'normal-off-host', 'past-center', 'past-cut-locus', 'promote-region-unsupported', 'radius-too-small',
        'stretch-unsupported', 'through-cut-unsupported', 'unknown-face', 'unsupported-host', 'wraps-band',
        'zero-normal',
    ],
    'draw.arcTwoPoint': [
        'bump-unsupported', 'collinear-points', 'crosses-edge', 'decal-too-wide-for-straight-cut', 'degenerate-host',
        'development-deferred', 'edge-unplaceable', 'exits-host-face', 'face-not-in-mesh', 'full-turn',
        'geodesic-unconverged', 'host-kind-unsupported', 'invalid-radius', 'non-developable-host', 'non-manifold',
        'past-center', 'past-cut-locus', 'promote-region-unsupported', 'start-off-plane', 'stretch-unsupported',
        'through-cut-unsupported', 'wraps-band', 'zero-chord', 'zero-normal', 'zero-radius', 'zero-sweep',
    ],
    'draw.cuboid': [
        'degenerate-base', 'degenerate-height', 'edge-unplaceable', 'invalid-sweep', 'non-manifold',
        'non-planar-base', 'rim-off-plane',
    ],
    offset: [
        'boundary-unsupported', 'boundary-would-change', 'cannot-slant', 'curved-pull-unsupported', 'degenerate-face',
        'edge-between-curved-faces', 'inset-not-flat', 'meets-wall', 'mixed-selection', 'not-a-chain', 'not-in-build',
        'nothing-to-offset', 'outset-off-face', 'past-center', 'reaches-far-wall', 'removes-solid',
        'self-crossing-solid', 'surface-cannot-offset', 'through-unsupported', 'through-void-wall', 'too-far',
        'undercuts', 'unknown-edge', 'unknown-face', 'unknown-vertex',
    ],
    erase: [
        'unknown-entity',
    ],
    move: [
        'not-rigid',
    ],
    transformEntities: [
        'cannot-fold', 'curved-neighbor', 'degenerate-matrix', 'edge-collapses', 'face-inverts',
        'face-kind-invariant', 'holed-face', 'ill-conditioned', 'needs-new-edge', 'no-change', 'not-affine',
        'nothing-to-transform', 'over-constrained', 'reflects', 'too-far', 'unknown-entity', 'would-stretch',
    ],
    unite: [
        'coincidence-contradicts', 'disjoint', 'empty-result', 'exact-refused', 'invalid-solid', 'inverted-operand',
        'non-manifold-result', 'numerical-failure', 'same-operand', 'tolerance-over-cap', 'unsupported-input',
    ],
    subtract: [
        'coincidence-contradicts', 'disjoint', 'empty-result', 'exact-refused', 'invalid-solid', 'inverted-operand',
        'non-manifold-result', 'numerical-failure', 'same-operand', 'tolerance-over-cap', 'unsupported-input',
    ],
    intersect: [
        'coincidence-contradicts', 'disjoint', 'empty-result', 'exact-refused', 'invalid-solid', 'inverted-operand',
        'non-manifold-result', 'numerical-failure', 'same-operand', 'tolerance-over-cap', 'unsupported-input',
    ],
    sweep: [
        'path-curve-kind', 'path-folds-back', 'path-not-a-wire', 'path-not-open-chain', 'translation-path',
        'unknown-edge', 'unknown-face', 'walls-fold-flat',
    ],
};

export const refusalCodes = Object.fromEntries(Object.entries(OF_ITS_OWN).map(([verb, codes]) => [verb, [...codes, ...EVERY_VERB]]));

export const codes = Object.entries(refusalCodes).map(([verb, stored]) => ({
    name: `refusal codes of ${verb}`,
    run({ K }) {
        const current = K.refusalCodes(verb);
        equal({ added: current.filter((c) => !stored.includes(c)), removed: stored.filter((c) => !current.includes(c)) },
            { added: [], removed: [] }, `changes in the refusal codes of ${verb}`);
    },
}));
