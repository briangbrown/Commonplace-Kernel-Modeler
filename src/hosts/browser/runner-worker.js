// The worker of the runner (docs/designs/D008-security-privacy.md): it tries the geometry of a document from outside, so
// that whatever goes wrong with it goes wrong here, where runner.js can end it. It obeys a policy of its own, which
// `_headers` sends with this file, and may fetch nothing.
// It says 'ready', takes the records of all definitions in one message, and answers for each with what it found, until one
// has an error. Each message is a sign that it goes on.
import * as K from '@commonplace-technologies/kernel'; // not by packages.js, which would bring three.js along
import { load } from '../../core/formats/read.js';

const geometry = { loadModel: K.loadModel, validate: K.validate };

/** What is wrong with one definition, { problems } or { error }, after it was loaded and drawn. Its model is not kept. */
function tried(records) {
    const { model, ...found } = load(records, geometry);
    if (model) {
        postMessage('loaded');
        // as buildGeo in app.js does. An error that comes here comes there too, where it is told.
        try {
            K.tessellate(model).frame({ curvature: false, faceDebug: false });
        } catch {}
    }
    return found;
}

await K.loadKernel();
self.onmessage = ({ data: definitions }) => {
    for (const records of definitions) {
        const found = tried(records);
        postMessage(found);
        if (found.error) break;
    }
};
postMessage('ready');
