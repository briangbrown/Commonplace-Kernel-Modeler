// The worker of the runner, here without a browser: this process stands in for the worker's side of the messages.
import assert from 'node:assert/strict';
import test from 'node:test';
import { K } from '../src/packages.js';

test('the worker makes the display of each definition before it reports the definition as done', async () => {
    const said = [],
        worker = { onmessage: null };
    Object.assign(globalThis, { self: worker, postMessage: (message) => said.push(message) });
    await import('../src/hosts/browser/runner-worker.js');
    assert.deepEqual(said.splice(0), ['ready']);
    const model = new K.Model();
    await K.draw.line(model, {
        points: [
            [0, 0, 0],
            [1, 0, 0],
            [1, 1, 0],
        ],
        closed: true,
    });
    const { format, formatVersion, mesh } = K.saveModel(model),
        display = Object.getPrototypeOf(K.tessellate(model)),
        { frame } = display;
    display.frame = function (...options) {
        said.push('drawn');
        return frame.apply(this, options);
    };
    worker.onmessage({ data: Array(2).fill({ format, formatVersion, mesh }) });
    const one = ['loaded', 'drawn', { problems: 0 }];
    assert.deepEqual(said, [...one, ...one]);
});
