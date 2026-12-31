// The loose geometry of a definition as one operand: solids beside a loose sheet and a line, cut by a group.
import {K} from './lib.mjs';
const box=async(m,x,y,z,a,b,c)=>{const r=await K.draw.line(m,{points:[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]],closed:true});const p=await K.offset(m,{mode:"push",faceIds:[r.created.faces[0]],distance:c});if(!p.ok)throw new Error(p.error.code);};
const say=(n,m,r)=>{const q=K.query(m);console.log('|',n,'|',r.ok?'Accepted'+(r.value.faceted?', in facets':''):'Refused, `'+r.error.code+'`','|',q.counts().faceCount+' faces, closed '+q.bodies().map(b=>b.closed).join('/')+', '+(q.massProperties().volume?.toFixed(3)??'no')+' m³, problems '+K.validate(m).problems.length,'|');};
const root=async(loose)=>{const m=new K.Model();await box(m,0,0,0,5,.3,3);await box(m,0,4,0,5,.3,3);if(loose){await K.draw.line(m,{points:[[0,8,0],[2,8,0],[2,9,0]],closed:true});await K.draw.line(m,{points:[[6,0,0],[9,0,0]]});}return m;};
const cut=async(x,y,z,a,b,c)=>{const m=new K.Model();await box(m,x,y,z,a,b,c);return m;};
for(const loose of [false,true]){const w=loose?'two walls, a loose sheet and a line':'two walls';
 let m=await root(loose);say(`Subtract a window block from ${w}`,m,await K.subtract(m,{other:await cut(1,-1,1,1,2,1)},{exactOnly:true}));
 m=await root(loose);say(`Subtract a block that misses, from ${w}`,m,await K.subtract(m,{other:await cut(1,10,1,1,2,1)},{exactOnly:true}));
 m=await root(loose);say(`Unite a block with ${w}`,m,await K.unite(m,{other:await cut(4,-1,1,3,2,1)},{exactOnly:true}));}
