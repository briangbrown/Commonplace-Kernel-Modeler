// STL shells of the sample as the app writes them: closedness, over-shared edges, volume, and PDF scope inputs
import fs from 'node:fs';const t=fs.readFileSync('../IO/out/sample.stl','utf8').split('\n').filter(l=>l.startsWith('vertex ')).map(l=>l.slice(7));
const e=new Map();for(let i=0;i<t.length;i+=3)for(let k=0;k<3;k++){const a=t[i+k],b=t[i+(k+1)%3],id=a<b?a+'|'+b:b+'|'+a;const x=e.get(id)||[0,0];x[a<b?0:1]++;e.set(id,x)}
let o=0,v=0,f=0;for(const[p,q]of e.values()){if(p+q===1)o++;else if(p+q>2)v++;else if(p!==1)f++}console.log('tri',t.length/3,'open',o,'over',v,'flip',f);
const s=fs.readFileSync('../IO/out/sample.step','utf8');console.log('step',s.length,(s.match(/MANIFOLD_SOLID_BREP/g)||[]).length,(s.match(/ADVANCED_FACE/g)||[]).length,(s.match(/=\s*PLANE\(/g)||[]).length,(s.match(/COLOUR/g)||[]).length);
