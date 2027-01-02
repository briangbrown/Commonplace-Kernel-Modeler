// The session: the active tool, the group that is edited, and what is selected (D002). It follows the document by the
// events of the core, which knows nothing of it. D002-7 makes a store of it.

/** What the session takes from the core. `Place` is an edit context, and `Edit` a transaction, as the core has them. */
interface Core<Place extends { inst: unknown }, Edit extends object> {
    doc: { id: number; insts: readonly unknown[] };
    contextIn(inst: Place['inst']): Place;
    onDocument: {
        (event: 'replacing', listener: (e: { tx: Edit }) => void): void;
        (event: 'ended', listener: (e: Ended<Place, Edit>) => void): void;
    };
}
/** Of an edit, undo or redo that is over, what matters here. */
interface Ended<Place extends { inst: unknown }, Edit> {
    tx: Edit | null;
    /** The group that the user is in again, because the step that they left it with was taken back. */
    enters: Place['inst'];
    /** What the edit wants selected. */
    selects: Selected<Place['inst']> | null;
}
interface Selected<Instance> {
    faces?: Iterable<string>;
    edges?: Iterable<string>;
    insts?: Iterable<Instance>;
    /** Only where something is selected: it takes the place of that, which came back with other ids. */
    instead?: boolean;
}

export function createSession<
    Place extends { inst: unknown },
    Edit extends { at: Place | null; documents: [number, number] | null },
>({ doc, contextIn, onDocument }: Core<Place, Edit>) {
    type Instance = Place['inst'];
    const state = {
        tool: null as string | null,
        editInst: null as Instance, // the group instance being edited, or null for the model itself
        lockAxis: null as number | null, // 0, 1, 2 or null (arrow keys)
        shiftAxis: null as number | null, // axis held with Shift
        paint: '#c96f4a' as string | null,
        typing: null as string | null, // the value being typed: '' once it is emptied again, null when none is
    };
    const selection = { faces: new Set<string>(), edges: new Set<string>(), insts: new Set<Instance>() };
    function clearSelection() {
        selection.faces.clear();
        selection.edges.clear();
        selection.insts.clear();
    }
    /** Select faces, edges and instances, and nothing else. */
    function select({ faces = [], edges = [], insts = [] }: Selected<Instance>) {
        clearSelection();
        for (const f of faces) selection.faces.add(f);
        for (const e of edges) selection.edges.add(e);
        for (const i of insts) selection.insts.add(i);
    }
    const selectionEmpty = () => !selection.faces.size && !selection.edges.size && !selection.insts.size;
    /** The edit context that the user is in. */
    const ctx = () => contextIn(doc.insts.includes(state.editInst) ? state.editInst : null);

    function enter(inst: Instance) {
        state.editInst = inst;
        clearSelection();
    }
    /** The group that was edited when another document took the place of this one, by the step that brought it. */
    const leftIn = new WeakMap<Edit, Instance>();
    onDocument('replacing', ({ tx }) => {
        if (!leftIn.has(tx)) leftIn.set(tx, state.editInst); // a redo does not ask again
    });
    onDocument('ended', ({ tx, enters, selects }) => {
        if (tx && leftIn.has(tx)) enter((doc.id === tx.documents?.[0] && leftIn.get(tx)) || null);
        if (enters) enter(enters);
        // the user can have entered another group since the edit was asked for: what is selected there stays
        if (selects && ctx().inst === tx?.at?.inst && !(selects.instead && selectionEmpty())) select(selects);
        if (state.editInst && !doc.insts.includes(state.editInst)) enter(null); // the group is gone
    });
    return { state, selection, clearSelection, select, selectionEmpty, ctx };
}
