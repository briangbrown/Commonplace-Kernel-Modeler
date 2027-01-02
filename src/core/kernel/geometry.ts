// The kernel adapter (D003, ADR-0018): the one place that will hold every kernel call and every kernel model.
// Until D003-7 and D003-8 the operations and the display still call verbs and queries on a model that they get here.
import type * as Kernel from '@commonplace-technologies/kernel';
import type { Refusal, Result } from '../../base/index.ts';
import { EDITS, type EditName, type KernelError, type KernelNotice, noticeOf, refusalOf } from './codes.ts';
import { type KernelModule, type Models, UNDOABLE } from './models.ts';

export type Id = string;

/** What one kernel step did to one definition. Edges, and the ids that came and went, join the faces with their first reader (D010-3). */
export interface Lineage {
    definition: Id;
    became: { faces: Became[] };
}
/** A face after the step, or one that is gone, and the faces that it comes from. */
export interface Became {
    id: Id;
    kind: 'kept' | 'split' | 'merged' | 'made' | 'removed';
    from: readonly Id[];
}
/** `answer` is the verb's own, until D003-7 makes each edit a function that says in our terms what it made. */
export interface Edit<A> {
    lineage: Lineage[];
    answer: A;
}

/** What a verb answers, as far as it is read here. */
interface Answer {
    readonly ok: boolean;
    readonly error?: KernelError;
    readonly notices: readonly KernelNotice[];
    readonly became: {
        readonly faces: readonly { readonly face: Id; readonly kind: Became['kind']; readonly from: readonly Id[] }[];
    };
}
/** A refusal that gives no reason, which the kernel's types allow. */
const UNEXPLAINED: KernelError = { code: 'unexplained', message: '' };

/** The kernel has no such step (D004). */
const UNREACHABLE: Refusal = { code: 'history.unreachable', kind: 'unavailable', data: {} };

/** The geometry of one document: a kernel model for each definition, by the definition's id. */
export function createGeometry({ kernel: K, make }: { kernel: KernelModule; make: Models }) {
    const models = new Map<Id, Kernel.Model>();

    function modelOf(def: Id): Kernel.Model {
        const model = models.get(def);
        if (!model) throw new Error(`There is no definition ${def}.`);
        return model;
    }
    /** Takes a model in as a definition. Until D003-7 makes them all in here, and D003-9 loads them. */
    function adopt(def: Id, model: Kernel.Model): void {
        if (models.has(def)) throw new Error(`The definition ${def} is there already.`);
        if (!make.keepsItsSteps(model)) throw new Error(`The model of ${def} would forget steps that undo needs.`);
        models.set(def, model);
    }
    const walked = (done: boolean): Result<void> =>
        done ? { ok: true, value: undefined, notices: [] } : { ok: false, error: UNREACHABLE, notices: [] };

    /**
     * Runs one verb on a definition, as one step of an edit. `named` says which verb, for an edit that has several.
     * Until D003-7 makes each edit a function in here.
     */
    async function one<A extends Answer>(
        def: Id,
        edit: EditName,
        run: (model: Kernel.Model) => Promise<A>,
        named?: string,
    ): Promise<Result<Edit<A>>> {
        const verbs: readonly string[] = EDITS[edit],
            verb = named ?? (verbs.length === 1 ? verbs[0] : '');
        if (!verbs.includes(verb)) throw new Error(`${edit} has to say which of its verbs it runs.`);
        const answer = await run(modelOf(def)),
            notices = answer.notices.map((notice) => noticeOf(verb, notice));
        if (!answer.ok) return { ok: false, error: refusalOf(edit, verb, answer.error ?? UNEXPLAINED), notices };
        const faces = answer.became.faces.map(({ face, kind, from }) => ({ id: face, kind, from }));
        return { ok: true, value: { lineage: [{ definition: def, became: { faces } }], answer }, notices };
    }

    return {
        one,
        create: (def: Id): void => adopt(def, make.newModel()),
        adopt,
        /** An empty model, and a copy of one, that are no definition yet. Until D003-7. */
        newModel: make.newModel,
        copyOf: make.copyOf,
        modelOf,
        /** Lets the geometry of a definition go. Nothing may name that definition any more, undo and redo included. */
        release: (def: Id): void => void models.delete(def),
        definitions: (): Id[] => [...models.keys()],
        /** The kernel's saved form. */
        save: (def: Id) => K.saveModel(modelOf(def)),
        /** The kernel's own query. Until D003-8. */
        query: (def: Id) => K.query(modelOf(def)),
        /** Takes back, or makes again, one kernel step of a definition. */
        undo: (def: Id) => walked(K.undo(modelOf(def))),
        redo: (def: Id) => walked(K.redo(modelOf(def))),
        /** How many steps of a definition the undo list may hold, so that those of a refused edit still fit beside them. */
        undoable: (_def: Id): number => UNDOABLE,
    };
}
export type Geometry = ReturnType<typeof createGeometry>;
