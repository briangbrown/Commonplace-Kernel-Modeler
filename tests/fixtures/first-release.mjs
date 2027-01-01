// How the first release reads a file: its own code, so that a test can prove that it opens what later ones save (D011).
// Copied from section 3 of app.js on the branch v0, commit 9f80c51, and changed in layout and one type comment alone. Never bring it up to date.
// It runs on the installed kernel, which is the first release's own only while that is 0.2.0.
// What that kernel loses of a file from a later one is what tests/kernel-floor.test.mjs finds, while KERNEL_FLOOR is 0.2.0.
import { K, THREE } from '../../src/packages.js';

const M4 = THREE.Matrix4;
class Refusal extends Error {}
const newId = (p) => `${p}-new`;
const newModel = () => new K.Model({ history: new K.MeshHistory({ maxStackSize: 400 }) });

/** A kernel model with the face colors the kernel does not keep. The root and every group definition is one. */
class Part {
    constructor(model = newModel(), colors = new Map()) {
        this.model = model;
        this.colors = colors;
        this.geo = null;
    }
    get q() {
        return K.query(this.model);
    }
}

/** Read a saved document into fresh parts; throws a Refusal that names what is wrong. */
export function deserializeDoc(data) {
    if (!data || data.app !== 'plumbline' || !data.root) throw new Refusal('This is not a Plumbline file.');
    const part = (p) => {
        /** @type {any} */
        const r = K.loadModel(p.mesh, { tolerances: 'keep' });
        if (!r.ok) throw new Refusal(`The file could not be read: ${r.error?.message || 'unknown reason'}`);
        return new Part(r.model, new Map(p.colors || []));
    };
    const out = { root: part(data.root), defs: new Map(), insts: [] };
    for (const d of data.defs || []) out.defs.set(d.id, { id: d.id, name: d.name || 'Group', part: part(d) });
    for (const i of data.insts || []) {
        if (!out.defs.has(i.defId)) continue;
        out.insts.push({ id: i.id || newId('i'), defId: i.defId, matrix: new M4().fromArray(i.matrix) });
    }
    return out;
}
