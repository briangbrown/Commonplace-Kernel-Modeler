// `erase` of a line that divides a flat face leaves no face in two cases with an arc, where it should leave one.
// No workaround for 1a, 1b and 2: every order of the lines gives the same, and a known limit says what a user can do.
// For 1c Plumbline erases the arcs after the straight lines: see entry 12 of its workaround register.
//
// Bug report: erase of the edge between two flat faces in one plane removes both, when one of them has an arc
//
// What you expected:
//   `erase` of a line that divides a flat face gives the one face back. The page "Erase" says that the two faces become
//   one, "the inverse of drawing the line that split them".
// What happened:
//   No face is left. `ok` is true, there is no notice, and `removed.faces` names both. I found two cases:
//   1. One of the faces has exactly four sides, and one of them is an arc.
//      a. An upright face has three straight sides and an arc on top, and a line across it makes two faces of it. After
//         `erase` of this line the three sides and the arc stay, without a face.
//      b. A circle on the front of a box is pushed in, and a rectangle is drawn over its edge. What lies on the front has
//         three straight sides and a piece of the circle. After `erase` of the straight sides the front is gone, and the
//         box is open.
//      c. A rectangle is drawn on the front, and then a circle over its right side. The circle does not go in. One call of
//         `erase` takes the straight lines inside the circle and two of its five arcs, and the next one the other three.
//         After it the front is gone. When the first call takes only the straight lines, and the next one all five arcs, the
//         front stays.
//   2. A circle is drawn on the front of a box. After `erase` of its one edge the front is gone, when
//      a. a rectangle was drawn after it, whose side touches it exactly where its edge begins and ends.
//      b. a line was drawn before it, from a side of the front through the place of the circle, that ends on the front.
//      c. another circle that stands on it touches it.
// Anything else:
//   In case 1 the one face is there when a line from outside ends on one of the four sides, or when two straight sides
//   stand in place of the arc. 1a happens on upright, sloped and level planes, but not on z = 0, and not when the face is a
//   side of a solid, or of an open shape with more sides. A side of a rectangle drawn in the face does the same as the line
//   across it, and so does a side of an arched door that is drawn on a plain rectangle.
//   2a happens on a single upright face too. The front stays when the rectangle stands a little away from the circle, or
//   was drawn first, and when a triangle stands in the place of the circle. In 2b the line does not divide the circle. It
//   does when it is drawn after the circle, and then the front stays. So it does in 2c when the circles are a little apart or
//   overlap. In all three it stays when a line from outside ends on the circle. I cannot tell whether the cases have one cause.
import { draw, erase, loadKernel, Model, offset, query } from '@commonplace-technologies/kernel';

await loadKernel();
/** Draws an upright face with this top, divides it with a line, erases the line, and counts the faces that are left. */
async function facesLeft(drawTop) {
    const model = new Model(),
        q = query(model);
    const line = (...points) => draw.line(model, { points, closed: false });
    await line([-2, 0, 2], [-2, 0, 0], [2, 0, 0], [2, 0, 2]);
    await drawTop(model, line);
    const before = new Set(q.edgeIds());
    await line([-2, 0, 1], [2, 0, 1]);
    // the line across is the only new edge that does not stand upright
    const isLevel = (id) => [q.edge(id).start, q.edge(id).end].every((end) => q.position(end)[2] === 1);
    await erase(model, { entityIds: [q.edgeIds().find((id) => !before.has(id) && isLevel(id))] });
    return q.faceIds().length;
}
const arc = await facesLeft((model) =>
        draw.arcTwoPoint(model, { start: [2, 0, 2], end: [-2, 0, 2], bulge: [0, 0, 4] }),
    ),
    straight = await facesLeft((_, line) => line([2, 0, 2], [0, 0, 4], [-2, 0, 2]));

/** Whether the front of a box is there after `work`, which gets the front, a function that draws on it, and the model. */
async function frontStays(work) {
    const model = new Model(),
        q = query(model);
    const rectangle = (corners) => draw.rectangle(model, { corners });
    await rectangle([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
    ]);
    const [floor] = q.faceIds();
    await offset(model, { mode: 'push', faceIds: [floor], distance: 8 * Math.sign(q.face(floor).normal[2]) });
    const isCorner = (id) => q.position(id).every((v) => v === 0),
        front = () => q.faceIds().find((id) => q.face(id).normal?.[1] < -0.9 && q.face(id).outline.some(isCorner));
    /** Draws a rectangle on the front, between two corners. */
    const drawOnFront = ([x0, z0], [x1, z1]) =>
        rectangle([
            [x0, 0, z0],
            [x1, 0, z0],
            [x1, 0, z1],
            [x0, 0, z1],
        ]);
    await work({ model, q, front, drawOnFront });
    return !!front();
}
const circleOn = (model, face, x, z = 4) =>
    draw.circle(model, { center: [x, 0, z], radius: 1.5, normal: [0, -1, 0], hostFaceId: face });

const besideRecess = await frontStays(async ({ model, q, front, drawOnFront }) => {
    const { created } = await circleOn(model, front(), 5);
    await offset(model, { mode: 'push', faceIds: [created.faces[0]], distance: -0.5 });
    await drawOnFront([1, 3.5], [4, 4.5]);
    // the sides of the rectangle that divide the front: each has two flat faces that look the same way
    const isOnFront = (id) =>
        q.face(id).flat && q.face(id).normal[1] < -0.9 && q.position(q.face(id).outline[0])[1] === 0;
    const sides = q.edgeIds().filter((id) => {
        const { curve, faceIds } = q.edge(id);
        return curve === 'line' && faceIds.length === 2 && faceIds.every(isOnFront);
    });
    await erase(model, { entityIds: sides });
});
/** Draws a rectangle and then a circle over its right side, and erases what the calls take of the lines in the circle. */
const withoutCircle = (...calls) =>
    frontStays(async ({ model, q, front, drawOnFront }) => {
        const before = new Set(q.edgeIds());
        await drawOnFront([1, 3.5], [4, 4.5]);
        await circleOn(model, front(), 5);
        const ends = (id) => [q.edge(id).start, q.edge(id).end].map((end) => q.position(end)[0]),
            lines = q
                .edgeIds()
                .filter((id) => !before.has(id) && ends(id).every((x) => x > 3.5))
                .map((id) => ({ id, isStraight: q.edge(id).curve === 'line', x: Math.min(...ends(id)) }));
        for (const takes of calls) await erase(model, { entityIds: lines.filter(takes).map(({ id }) => id) });
    });
const isLeft = ({ x }) => x < 4,
    inTwoParts = await withoutCircle(
        (line) => line.isStraight || !isLeft(line),
        (line) => !line.isStraight && isLeft(line),
    ),
    arcsLast = await withoutCircle(
        ({ isStraight }) => isStraight,
        ({ isStraight }) => !isStraight,
    );

/** Draws a shape, then a rectangle that touches it at [6.5, 0, 4], and erases the shape. */
const withoutShape = (drawShape) =>
    frontStays(async ({ model, q, front, drawOnFront }) => {
        const before = new Set(q.edgeIds());
        await drawShape(model, front());
        const shape = q.edgeIds().filter((id) => !before.has(id));
        await drawOnFront([6.5, 2], [9, 6]);
        await erase(model, { entityIds: shape });
    });
const circle = await withoutShape((model, front) => circleOn(model, front, 5)),
    triangle = await withoutShape((model) =>
        draw.line(model, {
            points: [
                [6.5, 0, 4],
                [5, 0, 5],
                [5, 0, 3],
            ],
            closed: true,
        }),
    );

const crossed = await frontStays(async ({ model, q, front }) => {
    await draw.line(model, {
        points: [
            [0, 0, 4.3],
            [9, 0, 4.4],
        ],
        closed: false,
    });
    await circleOn(model, front(), 5);
    await erase(model, { entityIds: q.edgeIds().filter((id) => q.edge(id).curve !== 'line') });
});

const touched = await frontStays(async ({ model, q, front }) => {
    const { created } = await circleOn(model, front(), 5, 2.5);
    await circleOn(model, front(), 5, 5.5);
    await erase(model, { entityIds: q.face(created.faces[0]).edgeIds.map((id) => q.edgeIdOf(id)) });
});

const say = (stays) => (stays ? 'there' : 'gone');
console.log(`Now:    faces left under an arc ${arc}, under two straight sides ${straight}`);
console.log(`        the front of the box: beside a round recess ${say(besideRecess)}`);
console.log(
    `        without a circle over a rectangle: the arcs in two parts ${say(inTwoParts)}, together ${say(arcsLast)}`,
);
console.log(`        without a circle: beside a rectangle ${say(circle)}, over a line ${say(crossed)},`);
console.log(`        below another circle ${say(touched)}`);
console.log(`        without a triangle beside a rectangle ${say(triangle)}`);
console.log('Wanted: faces left under an arc 1, under two straight sides 1, and the front of the box there each time');
const closed =
    arc === 1 && straight === 1 && besideRecess && inTwoParts && arcsLast && circle && triangle && crossed && touched;
console.log(closed ? 'The gap is closed.' : 'The gap is open.');
process.exitCode = closed ? 0 : 1;
