// The session follows the core by its events alone, here those of a core made up for the test, without a page (D002).
// tests/core/targets.test.mjs and empty-group.test.mjs hold the same with the operations of the application.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../src/client/session/index.ts';

const [HOUSE, SHED] = [{ id: 'house' }, { id: 'shed' }];

/** A session beside a document with two groups, and a function that tells it of an event. */
function beside() {
    const listeners = { replacing: [], ended: [] },
        doc = { id: 1, insts: [HOUSE, SHED] };
    const session = createSession({
        doc,
        contextIn: (/** @type {{ id: string } | null} */ inst) => ({ inst }),
        onDocument: (event, listener) => listeners[event].push(listener),
    });
    const tell = (event, /** @type {Record<string, any>} */ { at = null, ...rest } = {}) => {
        const tx = rest.tx ?? { at: { inst: at }, documents: null };
        for (const listener of listeners[event]) listener({ enters: null, selects: null, ...rest, tx });
    };
    const selected = () => Object.values(session.selection).map((ids) => [...ids]);
    return { ...session, doc, tell, selected };
}

test('what an edit made is selected in the group where it was made, and not in another one', () => {
    const { state, select, tell, selected } = beside();
    select({ edges: ['e1'] });
    tell('ended', { selects: { faces: ['f1'] } });
    assert.deepEqual(selected(), [['f1'], [], []], 'in the model itself');
    state.editInst = HOUSE;
    tell('ended', { at: HOUSE, selects: { faces: ['f2'] } });
    assert.deepEqual(selected(), [['f2'], [], []], 'in a group');
    for (const at of [null, SHED]) tell('ended', { at, selects: { faces: ['f3'], insts: [SHED] } });
    assert.deepEqual(selected(), [['f2'], [], []], 'the user is in another one');
    tell('ended');
    assert.deepEqual(selected(), [['f2'], [], []], 'an edit that wants nothing selected');
});

test('faces that came back with other ids are selected in place of the selection, and not when nothing was selected', () => {
    const { clearSelection, select, tell, selected } = beside();
    select({ faces: ['f1'] });
    tell('ended', { selects: { faces: ['f2'], instead: true } });
    assert.deepEqual(selected(), [['f2'], [], []]);
    clearSelection();
    tell('ended', { selects: { faces: ['f3'], instead: true } });
    assert.deepEqual(selected(), [[], [], []], 'Move on what the pointer was over selects nothing');
});

test('New ends the edited group, its undo leads back into it, and a redo does not change where the next undo leads', () => {
    const { state, select, doc, tell, selected } = beside(),
        tx = { at: { inst: null }, documents: [1, 2] };
    const put = (id, insts) => {
        if (id === 2) tell('replacing', { tx });
        Object.assign(doc, { id, insts });
        tell('ended', { tx });
    };
    state.editInst = HOUSE;
    select({ faces: ['f1'] });
    put(2, []);
    assert.deepEqual([state.editInst, selected()], [null, [[], [], []]]);
    put(1, [HOUSE, SHED]);
    assert.equal(state.editInst, HOUSE);
    state.editInst = SHED;
    put(2, []);
    assert.equal(state.editInst, null);
    put(1, [HOUSE, SHED]);
    assert.equal(state.editInst, HOUSE);
});

test('a group that is gone is no longer edited, and one that comes back is entered only when the event says so', () => {
    const { state, select, ctx, doc, tell, selected } = beside();
    state.editInst = HOUSE;
    select({ faces: ['f1'] });
    doc.insts = [SHED];
    assert.equal(ctx().inst, null);
    tell('ended');
    assert.deepEqual([state.editInst, selected()], [null, [[], [], []]]);
    doc.insts = [HOUSE, SHED];
    tell('ended');
    assert.equal(state.editInst, null);
    select({ insts: [SHED] });
    tell('ended', { enters: HOUSE });
    assert.deepEqual([state.editInst, selected()], [HOUSE, [[], [], []]]);
});
