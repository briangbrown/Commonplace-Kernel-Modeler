// What went wrong when the path starts on the profile's outline? One piece at a time.
import {K,V3,M4,vec,arr} from './lib.mjs';
const L=[[0,0],[1,0],[1,.4],[.5,.4],[.5,1],[0,1]],mx=.5,my=2.8/6;
const mk=async(path,clear)=>{const d=vec(path[1]).sub(vec(path[0])).normalize(),r=new V3(0,0,1).cross(d);const m=new K.Model();const p=await K.draw.line(m,{points:L.map(([a,b])=>arr(vec(path[0]).addScaledVector(r,a-mx).add(new V3(0,0,b-my+(clear?5:0))))),closed:true});const l=await K.draw.line(m,{points:path});const s=await K.sweep(m,{profileFaceId:p.created.faces[0],pathEdgeIds:l.value.halfEdgeIds});return m;};
const v=(m)=>[+K.query(m).massProperties().volume.toFixed(4),K.query(m).counts().faceCount];
for(const clear of [0,1]){const A=await mk([[0,3,0],[0,10,0],[-10,10,0],[-10,-5,0],[0,-5,0],[0,1,0]],clear),B=await mk([[0,1,0],[0,3,0]],clear);const a=v(A),b=v(B);const u=await K.unite(A,{other:B});console.log(clear?'path clear of the profile':'path starts on the outline','long',a,'short',b,'united',v(A),'sum',+(a[0]+b[0]).toFixed(4),JSON.stringify(u.value),'problems',K.validate(A).problems?.length||0);}
