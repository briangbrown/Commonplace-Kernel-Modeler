// Kernel behavior that can surprise a caller (finding KA-18), and what a bad or repeated writer does.
// The kernel's code that wraps these must expect them, so a change here is a change to that code.
import { accepted, equal, near, ok, refused } from './check.mjs';
import { box, box432, extent, faceToward, isBox, newModel, quietly, rect, summary, text } from './shapes.mjs';

async function throws(work, type, what) {
    let error = null;
    try {
        await work();
    } catch (e) {
        error = e;
    }
    equal(error?.name ?? 'nothing', type, `what ${what} throws`);
}
const top = (K, model) => faceToward(K.query(model), [0, 0, 1]);

let writers = 0;
/** A writer no case has named before: naming one again is what the last guard is about. */
const newWriter = () => `contract${++writers}`;

export const guards = [
    {
        name: 'refusalCodes takes a drawing verb only under its full name',
        async run({ K }) {
            ok(K.refusalCodes('draw.line').length > 0, 'the codes of draw.line');
            await throws(() => K.refusalCodes('line'), 'TypeError', "refusalCodes('line')");
        },
    },
    {
        name: 'an option placed among the operands is refused',
        async run({ K }) {
            const model = await box432(K),
                before = text(K, model);
            await quietly(async () =>
                refused(
                    await K.offset(model, { mode: 'push', faceIds: [top(K, model)], distance: 1, dryRun: true }),
                    'invalid-operands',
                    'dryRun as an operand',
                ),
            );
            equal(text(K, model), before, 'the model');
        },
    },
    {
        name: 'canRun answers with a promise, and checks operands only',
        async run({ K }) {
            const model = await box432(K),
                operands = { mode: 'push', faceIds: [top(K, model)], distance: -5 };
            const answer = K.canRun(model, 'offset', operands);
            equal(typeof answer?.then, 'function', 'the answer of canRun has a then()');
            equal((await answer).ok, true, 'canRun of a push that would remove the solid');
            await quietly(async () => refused(await K.offset(model, operands), 'too-far', 'that push'));
        },
    },
    {
        name: 'offset: a refusal names what would fit, and is not written to the console',
        async run({ K }) {
            const model = await box432(K),
                faceIds = [top(K, model)];
            let push, inset;
            const count = await quietly(async () => {
                push = refused(
                    await K.offset(model, { mode: 'push', faceIds, distance: -5 }),
                    'too-far',
                    'a push past the bottom',
                );
                inset = refused(
                    await K.offset(model, { mode: 'inset', faceIds, distance: 5 }),
                    'too-far',
                    'an inset past the middle',
                );
            });
            equal(count, 0, 'warnings written to the console');
            near(push.stops, [-2], 'where the push would stop');
            // the largest inset is stated only in the sentence, from which the caller has to read it (D003)
            equal(
                [inset.stops ?? null, inset.message.match(/about (\d+(?:\.\d+)?)/)?.[1]],
                [null, '1.5'],
                'the largest inset',
            );
        },
    },
    {
        name: 'solids that do not overlap: intersect is refused, subtract succeeds and changes no shape or id',
        async run({ K }) {
            const model = await box432(K),
                before = text(K, model),
                other = await box(K, 10, 0, 11, 1, 0, 1);
            refused(await K.intersect(model, { other }), 'empty-result', 'intersect');
            equal(text(K, model), before, 'the model after the refusal');
            const q = K.query(model),
                ids = () => [q.faceIds(), q.edgeIds(), q.vertexIds()].map((list) => list.sort()),
                had = ids();
            const r = accepted(await K.subtract(model, { other }), 'subtract');
            equal(
                [r.created.faces.length, r.removed.faces.length, r.became.faces.length],
                [0, 0, 0],
                'faces the result names',
            );
            // the saved form lists the same records in another order, so its text is not compared here
            equal(ids(), had, 'the ids');
            isBox(K, model, 'the box');
            near(
                extent(K, model),
                [
                    [0, 0, 0],
                    [4, 3, 2],
                ],
                'its extent',
            );
        },
    },
    {
        name: 'unite: an empty model is refused',
        async run({ K }) {
            const empty = newModel(K);
            refused(await K.unite(empty, { other: await box432(K) }), 'unsupported-input', 'uniting a box into it');
            equal(summary(K, empty).faces, 0, 'its faces');
        },
    },
    {
        name: 'loadKernel: an invalid writer throws',
        async run({ K }) {
            for (const writer of ['z1', 'BAD', 'a'.repeat(25)])
                await throws(() => K.loadKernel({ writer }), 'RangeError', `the writer ${writer}`);
        },
    },
    {
        // Leaves the kernel with a writer of its own, so the cases after it get ids no model holds.
        name: 'loadKernel: a writer named again after another one issues its ids again, over what holds them',
        async run({ K }) {
            const model = newModel(K),
                first = newWriter();
            const draw = (x) => K.draw.rectangle(model, { corners: rect(x, 0, x + 1, 1) });
            await K.loadKernel({ writer: first });
            const one = accepted(await draw(0), 'the first square');
            ok(one.created.faces[0].startsWith(`${first}_`), 'an id starts with its writer');
            await K.loadKernel();
            accepted(await draw(2), 'the second square');
            ok(
                K.query(model)
                    .faceIds()
                    .every((id) => id.startsWith(`${first}_`)),
                'without a writer named, the last one stays',
            );

            await K.loadKernel({ writer: newWriter() });
            accepted(await draw(4), 'the third square');
            await K.loadKernel({ writer: first });
            const again = accepted(await draw(6), 'the fourth square');
            // the fourth square took the first one's ids and its place in the model, and nothing says so
            equal(
                [again.created.faces.length, again.notices.length, summary(K, model).faces, summary(K, model).problems],
                [0, 0, 3, 0],
                'faces made, notices, faces in the model, problems',
            );
            near(extent(K, model)[0], [2, 0, 0], 'where the model starts, without the first square');
            await K.loadKernel({ writer: newWriter() });
        },
    },
];
