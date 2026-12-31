// Which public names differ, and how many refusal codes, between 0.1.6 and 0.2.0.
const L = async (v) => import(`${import.meta.dirname}/../versions/v${v}/node_modules/@commonplace-technologies/kernel/index.js`);
const a = await L('0.1.6'), b = await L('0.2.0'); await a.loadKernel(); await b.loadKernel();
console.log('runtime exports 0.1.6', Object.keys(a).length, '0.2.0', Object.keys(b).length, 'gone', Object.keys(a).filter((k) => !(k in b)).length, 'new', Object.keys(b).filter((k) => !(k in a)).length);
const verbs = ['offset','sweep','unite','subtract','intersect','transformEntities','erase','loft','revolve','fillet','patch','skin','merge','imprint','move','draw.line','draw.rectangle','draw.circle','draw.arcTwoPoint'];
const all = (K) => { const s = new Set(); for (const v of verbs) { try { for (const c of K.refusalCodes(v)) s.add(v + ' ' + c); } catch (e) { s.add(v + ' ?' + e.message); } } return s; };
const A = all(a), B = all(b); const gone = [...A].filter((x) => !B.has(x)), neu = [...B].filter((x) => !A.has(x)); console.log('verb/code pairs', A.size, '->', B.size, 'gone', gone.length, 'new', neu.length); console.log(gone.slice(0, 12).join('; '));
const used = ['loadKernel','Model','query','draw','offset','transformEntities','planTransform','erase','sweep','unite','subtract','intersect','move','undo','redo','tessellate','saveModel','loadModel','validate','paperModel','paperPdf'];
console.log('names Plumbline uses that 0.1.6 did not have:', used.filter((k) => !(k in a)).join(', '));
