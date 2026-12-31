import {cr} from '../D024/color.mjs';
for (const c of ['#404040','#4a4a4a']) console.log(c, cr(c,'#ffffff').toFixed(2));
const w={S:.652,E:.5,N:.39,W:.495};for(const k of [1,.7,.447]){const f=x=>x*k+.05;console.log(k,(f(w.S)/f(w.E)).toFixed(3),(f(w.E)/f(w.N)).toFixed(3),(f(w.W)/f(w.N)).toFixed(3),(f(w.S)/f(w.W)).toFixed(3))}
for (const a of ['#e0230f','#007f68','#2f6bb0']) console.log(a, cr(a,'#dcdfd6').toFixed(2), cr(a,'#ffffff').toFixed(2));
for (const a of ['#ff4d3d','#7ff0c4','#4f9bff']) console.log(a, cr(a,'#2b2c28').toFixed(2));
