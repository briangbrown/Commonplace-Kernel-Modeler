// What an edit that erases takes, and what it leaves (D005). Lines and faces are told by where they lie, never by id,
// because the kernel joins them and gives them other ids.
import { insideOf, isInPlane, toFace, toSegment } from './find.mjs';

const NEAR = 1e-6; // meters
const isOn = (p, lines) => lines.some(({ start, end }) => toSegment(p, start, end) < NEAR);
/** Points along a line. Of a curved one they lie on its chord, which tells it from others too. */
const pointsAlong = ({ start, end }) => [0.05, 0.35, 0.65, 0.95].map((t) => start.map((v, i) => v + (end[i] - v) * t));
const isWhole = (line, lines) => pointsAlong(line).every((p) => isOn(p, lines));
/** Whether a line lies on the straight line that goes on past both ends of another. */
function isInLine({ start, end }, line) {
    const past = (a, b) => a.map((v, i) => v + 1000 * (v - b[i]));
    return [start, end].every((p) => toSegment(p, past(line.start, line.end), past(line.end, line.start)) < NEAR);
}
/** Whether a line begins where another in line with it ends, and does not lie on it. */
function isPast(line, other) {
    const middle = line.start.map((v, i) => (v + line.end[i]) / 2);
    return !isOn(middle, [other]) && [line.start, line.end].some((p) => isOn(p, [other]));
}
/** Whether a face is still there, by itself or as a part of a larger one. */
function isThere(face, faces) {
    const p = face.flat && insideOf(face);
    return !p || faces.some((f) => f.flat && toFace(p, f) < NEAR);
}

const isClosed = ({ start, end }) => Math.hypot(...start.map((v, i) => v - end[i])) < NEAR;
/** The center and the radius of a whole circle: the middle of its line lies across from where it begins. */
const middleOf = ({ start, middle }) => [
    start.map((v, i) => (v + middle[i]) / 2),
    Math.hypot(...start.map((v, i) => v - middle[i])) / 2,
];
/** How long a line is. An arc is twice as long as its half, of which the chord and the radius are known. */
function lengthOf({ start, middle, end, curve }) {
    const far = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
    if (curve === 'line') return far(start, end);
    if (isClosed({ start, end })) return Math.PI * far(start, middle);
    const half = far(start, middle),
        height = Math.sqrt(Math.max(0, half ** 2 - (far(start, end) / 2) ** 2)),
        radius = half ** 2 / (2 * height);
    return 4 * radius * Math.asin(half / (2 * radius));
}
/** The box around faces of one plane, as its smallest corner and its largest one turned round, so that a larger box has smaller numbers. */
function boxOf(faces, edges) {
    const [{ normal }] = faces;
    const points = edges
        .filter((e) => faces.some((f) => f.edges.includes(e.id)))
        .flatMap((e) => {
            if (!isClosed(e)) return [e.start, e.middle, e.end];
            const [center, reach] = middleOf(e);
            // it reaches less far along an axis that its plane leans away from, and not at all across its plane
            const along = normal.map((n) => reach * Math.sqrt(Math.max(0, 1 - n * n)));
            return [-1, 1].map((way) => center.map((v, i) => v + way * along[i]));
        });
    return [1, -1].flatMap((way) => [0, 1, 2].map((i) => Math.min(...points.map((p) => way * p[i]))));
}

/**
 * The faces that are to be whole again, because only shapes went that were drawn on them: sets of faces in one plane that
 * named lines divide, each with the lines around it that were named and are to stay all the same.
 * - One of the faces is the wall around the shapes: nobody named it, or all of its lines. A wall that was named itself
 *   goes, with all that is in it, unless a face that was not named reaches as far as it. It is named itself when it
 *   reaches as far as the plane, and has most of its sides.
 * - The named lines around it are of outlines that were named whole. Each is where another face meets this plane that is
 *   to stay, or in line with the rest of a side.
 */
function wholeAgain({ faces, edges }, isNamed) {
    const named = edges.filter((line) => isNamed(line) && !line.wire),
        beside = (line) => faces.filter((f) => f.edges.includes(line.id)),
        dividing = named.filter((line) => {
            const [f, g, ...more] = beside(line);
            return !!g && !more.length && f.flat && g.flat && isInPlane(f, g);
        }),
        isOutlined = (face) => face.edges.every((id) => edges.some((e) => e.id === id && isNamed(e))),
        outlined = faces.filter((f) => named.some((line) => f.edges.includes(line.id)) && isOutlined(f));
    /** The faces that are one plane without the dividing lines, from one of them on. */
    const planeOf = (face) => {
        const plane = new Set([face]);
        for (const f of plane)
            for (const line of dividing.filter((l) => f.edges.includes(l.id)))
                for (const g of beside(line)) plane.add(g);
        return [...plane];
    };
    const sidesOf = (them) => edges.filter((e) => !dividing.includes(e) && them.some((f) => f.edges.includes(e.id))),
        along = (them) => sidesOf(them).reduce((sum, e) => sum + lengthOf(e), 0);
    const hasWall = (plane) => {
        const all = boxOf(plane, edges),
            asFarAsAll = plane.filter((f) => boxOf([f], edges).every((v, i) => v < all[i] + NEAR));
        return (
            plane.some((f) => !isNamed(f) && !outlined.includes(f))
            && (asFarAsAll.some((f) => !outlined.includes(f))
                || !asFarAsAll.some((f) => 2 * along([f]) > along(plane) + NEAR))
        );
    };
    /** Whether a side on which the line lies goes on past it in lines that nobody named. */
    const goesOn = (line, plane) => {
        if (line.curve !== 'line') return false;
        const isOfPlane = (e) => plane.some((f) => f.edges.includes(e.id)),
            side = edges.filter((e) => e.curve === 'line' && isInLine(e, line) && isOfPlane(e)),
            reached = [line];
        for (const part of reached)
            for (const e of side.filter((l) => !reached.includes(l) && isPast(l, part))) reached.push(e);
        return reached.some((e) => !isNamed(e));
    };
    let found = [];
    for (const line of dividing) {
        const [face] = beside(line);
        if (found.some((f) => f.plane.includes(face))) continue;
        const plane = planeOf(face),
            around = named.filter((l) => !dividing.includes(l) && plane.some((f) => f.edges.includes(l.id)));
        if (hasWall(plane)) found.push({ plane, around });
    }
    const meets = (line, plane) =>
            beside(line).some((f) => !plane.includes(f) && (!isNamed(f) || found.some((g) => g.plane.includes(f)))),
        stays = (line, plane) =>
            outlined.some((f) => f.edges.includes(line.id)) && (meets(line, plane) || goesOn(line, plane));
    // one that is not to be whole can take the reason away from another
    for (let last = 0; last !== found.length; ) {
        last = found.length;
        found = found.filter(({ plane, around }) => around.every((line) => stays(line, plane)));
    }
    return found;
}
/**
 * Whether the kernel can lose a plane in which it should make one face. Its request `erase-takes-arched-face` names both
 * cases:
 * - One of two faces that become one has four sides, of which one is an arc. Left out are a plane with an arc that no
 *   face of another plane meets, one with such a face beside the curved side of a round recess or bay, and one with such a
 *   face in which pieces of a circle go, because their order decides. An arch on a side of a solid is checked.
 * - A circle goes, and it or another one in the plane begins where another line ends, has a loose line that runs through
 *   it, or touches another circle.
 */
function canBeLostWithAnArc({ plane }, { faces, edges }, isNamed) {
    const ends = (e) => [e.start, e.end],
        meet = (e, other) => e !== other && ends(e).some((p) => ends(other).some((q) => toSegment(p, q, q) < NEAR)),
        others = faces.filter((f) => !plane.includes(f)),
        lines = edges.filter((e) => plane.some((f) => f.edges.includes(e.id))),
        isApart = (f) => !lines.some((e) => f.edges.includes(e.id)) || (f.flat && isInPlane(f, plane[0])),
        bordering = (e) => others.filter((f) => f.edges.includes(e.id)),
        goes = (e) => isNamed(e) && !bordering(e).length,
        curves = lines.filter((e) => e.curve !== 'line'),
        arcs = curves.filter((e) => !isClosed(e)),
        /** Whether a loose line that did not divide a circle runs through it, or another circle touches it. */
        isMet = (circle) => {
            const [center, far] = middleOf(circle);
            return edges.some((e) => {
                if (e.curve === 'line') return e.wire && toSegment(center, e.start, e.end) < far;
                const [other, reach] = middleOf(e);
                return e !== circle && isClosed(e) && Math.abs(toSegment(center, other, other) - far - reach) < NEAR;
            });
        },
        isInFour = (arc) =>
            plane.some(
                ({ edges: ids }) =>
                    ids.length === 4 && ids.includes(arc.id) && !arcs.some((e) => e !== arc && ids.includes(e.id)),
            ),
        isOfRecess = (arc) => isInFour(arc) && bordering(arc).some((f) => !f.flat);
    return (
        (arcs.length > 0 && others.every(isApart))
        || arcs.some(isOfRecess)
        || (arcs.length > 1 && arcs.some(isInFour) && arcs.some(goes))
        || (curves.some(goes) && curves.some((e) => isClosed(e) && (isMet(e) || edges.some((line) => meet(line, e)))))
    );
}
const at = (points) => points.map((p) => `[${p.map((v) => v.toFixed(3)).join(', ')}]`).join(' to ');

/**
 * What went wrong when the things with the ids `gone` were erased from a part, or ''. `was` and `is` are its faces and
 * lines before and after.
 * - What nobody named stays: each line, each face that has no line that was named, and each face from which only shapes
 *   went that were drawn on it.
 * - What was named is gone, apart from the lines of such a shape that are sides of the face on which it was drawn. Of an
 *   opening, and of what stands out, a line stays too where it is an edge of something else, such as a recess beside it:
 *   the solid is closed there, and has that edge.
 */
export function wrongAfterErase(was, gone, is, isOpening = false) {
    const isNamed = (x) => gone.has(x.id),
        lines = was.edges.filter((e) => !isNamed(e)),
        lost = lines.find((line) => !isWhole(line, is.edges));
    if (lost) return `The line ${at([lost.start, lost.end])} went along, and nobody named it`;

    const hasNamed = (face) => face.edges.some((id) => gone.has(id)),
        lostFace = was.faces.find((f) => !isNamed(f) && !hasNamed(f) && !isThere(f, is.faces));
    if (lostFace) return `The face ${at(lostFace.outline)} went along, and nobody named it or a line of it`;

    const whole = wholeAgain(was, isNamed),
        sound = whole.filter((w) => !canBeLostWithAnArc(w, was, isNamed)),
        // where a shape was, a place counts only in a plane without curves: it can lie beyond the chord of one
        isCurved = (face) => was.edges.some((e) => e.curve !== 'line' && face.edges.includes(e.id)),
        lostAround = sound
            .flatMap(({ plane }) => (plane.some(isCurved) ? plane.filter((f) => !isNamed(f)) : plane))
            .find((f) => !isThere(f, is.faces)),
        lostSide = sound.flatMap((w) => w.around).find((line) => !isWhole(line, is.edges));
    if (lostAround) return `The face ${at(lostAround.outline)} went along, and only shapes on it were to go`;
    if (lostSide) return `The line ${at([lostSide.start, lostSide.end])} went along, and a face that stays has it`;

    const leftFace = was.faces.find((f) => isNamed(f) && !hasNamed(f) && f.flat && insideOf(f) && isThere(f, is.faces));
    if (leftFace) return `The face ${at(leftFace.outline)} is still there`;

    const isEdge = (line) => {
        const [f, g] = is.faces.filter(({ edges }) => edges.includes(line.id));
        return !!g && !(f.flat && g.flat && isInPlane(f, g));
    };
    const edges = isOpening ? is.edges.filter((line) => !isEdge(line)) : is.edges;
    const mayStay = new Set(whole.flatMap((w) => w.around)),
        left = was.edges.find(
            (line) =>
                isNamed(line)
                && !mayStay.has(line)
                && pointsAlong(line).some((p) => isOn(p, edges) && !isOn(p, [...lines, ...mayStay])),
        );
    return left ? `The line ${at([left.start, left.end])} is still there` : '';
}
