// Makes the kernel models that become definitions, each with a history that outlasts the undo list (workaround 8).
import type * as Kernel from '@commonplace-technologies/kernel';

export type KernelModule = typeof Kernel;

/** The steps that each of them keeps for undo. The kernel keeps 50 of a clone and of a loaded model unless it is told a number. */
const KEPT = 400;
/** What the undo list may use of them: three for each of its 48 edits (ADR-0027). The rest is for an edit that is refused after some steps. */
export const UNDOABLE = 144;

export function createModels({ kernel: K }: { kernel: KernelModule }) {
    const history = () => ({ history: new K.MeshHistory({ maxStackSize: KEPT }) }),
        ours = new WeakSet<Kernel.Model>();
    function noted(model: Kernel.Model): Kernel.Model {
        ours.add(model);
        return model;
    }
    return {
        /** Whether a model keeps all the steps of UNDOABLE. One that was made in another way would lose some without a word. */
        keepsItsSteps: (model: Kernel.Model): boolean => ours.has(model),
        newModel: (): Kernel.Model => noted(new K.Model(history())),
        copyOf: (model: Kernel.Model): Kernel.Model => noted(model.clone(history())),
        loadModel(saved: Parameters<typeof K.loadModel>[0], options?: Parameters<typeof K.loadModel>[1]) {
            const r = K.loadModel(saved, { ...options, ...history() });
            if (r.ok) noted(r.model);
            return r;
        },
    };
}
export type Models = ReturnType<typeof createModels>;
