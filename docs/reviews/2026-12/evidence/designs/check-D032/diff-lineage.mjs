import { K, newModel, must, save, open, stored, box, rect, push } from '../D032/lib.mjs';
const m = newModel(); await box(m,0,0,0,4,3,2.5); const B = stored(save(m)); const n = open(B);
must(await K.draw.line(n,{points:[[2,0,2.5],[2,3,2.5]]}),'line'); await push(n, K.query(n).pickFace([1,1.5,9],[0,0,-1])?.faceId ?? K.query(n).bodies()[0].faces[0], 0.3);
const d = K.diff(B, stored(save(n))); console.log(JSON.stringify(d).slice(0,1500));
