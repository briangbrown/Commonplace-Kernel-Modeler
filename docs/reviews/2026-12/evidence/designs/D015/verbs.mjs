import {K,V3,M4,vec,arr} from './lib.mjs';
const say=(n,x)=>console.log(n+': '+(typeof x==='string'?x:JSON.stringify(x)));
const vol=(m)=>+(K.query(m).massProperties()?.volume??NaN).toFixed(5);
const st=(m)=>({v:vol(m),faces:K.query(m).counts().faceCount,curved:K.query(m).faceIds().filter(f=>!K.query(m).face(f).flat).length,bodies:K.query(m).bodies().map(b=>b.closed),problems:K.validate(m).problems?.length||0});
const box=async(m,x,y,z,a,b,c)=>K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]]},height:c});
const res=(r)=>r.ok?{ok:true,notices:(r.notices||[]).map(n=>n.code),value:r.value&&Object.keys(r.value)}:{refused:r.error.code,message:r.error.message.slice(0,110),stops:r.error.stops};
const face=(m,n,at)=>{const q=K.query(m);return q.faceIds().find(f=>{const g=q.face(f);return g.flat&&vec(g.normal).distanceTo(vec(n))<1e-6&&(!at||q.classifyPointOnFace(f,at)!=='outside'&&Math.abs(vec(q.position(g.outline[0])).sub(vec(at)).dot(vec(g.normal)))<1e-6);});};
const edge=(m,a,b)=>{const q=K.query(m);return q.edgeIds().find(e=>{const g=q.edge(e);const s=vec(q.position(g.start)),t=vec(q.position(g.end));return (s.distanceTo(vec(a))<1e-6&&t.distanceTo(vec(b))<1e-6)||(t.distanceTo(vec(a))<1e-6&&s.distanceTo(vec(b))<1e-6);});};
{ // revolve
  for(const deg of [90,360]){const m=new K.Model();const p=await K.draw.line(m,{points:[[2,0,0],[3,0,0],[3,0,2],[2,0,2]],closed:true});
  const r=await K.revolve(m,{profile:{kind:'face',faceId:p.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:deg});say('revolve face '+deg,[res(r),st(m),'expect '+(Math.PI*10*deg/360).toFixed(5)]);}
  const m=new K.Model();const p=await K.draw.line(m,{points:[[0,0,0],[3,0,0],[3,0,2],[0,0,2]],closed:true});say('revolve face with an edge on the axis',[res(await K.revolve(m,{profile:{kind:'face',faceId:p.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360})),st(m),(Math.PI*18).toFixed(5)]);
  const m2=new K.Model();const p2=await K.draw.line(m2,{points:[[-1,0,0],[3,0,0],[3,0,2],[-1,0,2]],closed:true});say('revolve face across the axis',res(await K.revolve(m2,{profile:{kind:'face',faceId:p2.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360})));
  const m3=new K.Model();const p3=await K.draw.line(m3,{points:[[2,0,0],[3,0,0],[3,0,2],[2,0,2]],closed:true});say('revolve dry run',res(await K.revolve(m3,{profile:{kind:'face',faceId:p3.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:90},{dryRun:true})));}
{ // fillet
  const m=new K.Model();await box(m,0,0,0,4,3,2);const e1=edge(m,[0,0,2],[4,0,2]);say('round one box edge',[res(await K.fillet(m,{kind:'edge',edgeId:e1,radius:.5})),st(m),(24-4*(.25-Math.PI*.25/4)).toFixed(5)]);
  const e2=edge(m,[0,3,2],[4,3,2]);say('round the opposite edge',[res(await K.fillet(m,{kind:'edge',edgeId:e2,radius:.5})),st(m)]);
  const m2=new K.Model();await box(m2,0,0,0,4,3,2);await K.fillet(m2,{kind:'edge',edgeId:edge(m2,[0,0,2],[4,0,2]),radius:.5});const q=K.query(m2);
  const adj=q.edgeIds().find(e=>{const g=q.edge(e);return g.curve==='line'&&Math.abs(vec(q.position(g.start)).x-0)<1e-6&&Math.abs(vec(q.position(g.end)).x)<1e-6&&Math.abs(vec(q.position(g.start)).z-2)<1e-6&&Math.abs(vec(q.position(g.end)).z-2)<1e-6;});
  say('round an edge that meets a round',[res(await K.fillet(m2,{kind:'edge',edgeId:adj,radius:.5})),st(m2)]);
  const m3=new K.Model();await box(m3,0,0,0,4,3,2);say('radius too large',res(await K.fillet(m3,{kind:'edge',edgeId:edge(m3,[0,0,2],[4,0,2]),radius:2.5})));
  const L=new K.Model();const f=await K.draw.line(L,{points:[[0,0,0],[6,0,0],[6,4,0],[3,4,0],[3,2,0],[0,2,0]],closed:true});await K.offset(L,{mode:'push',faceIds:[f.created.faces[0]],distance:2});say('round an inside corner',[res(await K.fillet(L,{kind:'edge',edgeId:edge(L,[3,2,0],[3,2,2]),radius:.5})),st(L)]);
  const c=new K.Model();const s=await K.draw.rectangle(c,{corners:[[0,0,0],[4,0,0],[4,3,0],[0,3,0]]});say('corner fillet of a flat face',[res(await K.fillet(c,{kind:'corner',firstEdgeId:edge(c,[0,0,0],[4,0,0]),secondEdgeId:edge(c,[4,0,0],[4,3,0]),radius:.5})),st(c)]);}
{ // offset chain, wall, and pushing the strip
  const m=new K.Model();const l=await K.draw.line(m,{points:[[0,0,0],[6,0,0],[6,4,0],[10,4,0]]});const r=await K.offset(m,{mode:'chain',edgeIds:l.value.halfEdgeIds,distance:.2,toward:[1,1,0]});say('chain offset',[res(r),st(m)]);
  const f=K.query(m).faceIds()[0];const p=await K.offset(m,{mode:'push',faceIds:[f],distance:3});say('push the strip',[res(p),st(m)]);
  const m1=new K.Model();const l1=await K.draw.line(m1,{points:[[0,0,0],[6,0,0]]});say('chain offset of one line',[res(await K.offset(m1,{mode:'chain',edgeIds:l1.value.halfEdgeIds,distance:.2,toward:[1,1,0]})),st(m1)]);
  const m2=new K.Model();const l2=await K.draw.line(m2,{points:[[0,0,0],[6,0,0]]});const a2=await K.draw.arcTwoPoint(m2,{start:[6,0,0],end:[8,2,0],bulge:[7.4142,.5858,0]});say('chain offset line and arc',[res(await K.offset(m2,{mode:'chain',edgeIds:[...l2.value.halfEdgeIds,...a2.value.edgeIds],distance:.2,toward:[1,1,0]})),st(m2)]);
  const b=new K.Model();await box(b,0,0,0,4,3,2);const q=K.query(b);const top=[[0,0,2],[4,0,2],[4,3,2]];const ids=[edge(b,top[0],top[1]),edge(b,top[1],top[2])];say('chain offset of edges of a solid',[res(await K.offset(b,{mode:'chain',edgeIds:ids,distance:.2,toward:[1,1,2]})),st(b)]);
  const w=new K.Model();const s=await K.draw.rectangle(w,{corners:[[0,0,0],[7,0,0],[7,2,0],[0,2,0]]});say('wall of a sheet',[res(await K.offset(w,{mode:'wall',faceIds:s.created.faces,distance:.1})),st(w)]);
  const h=new K.Model();await box(h,0,0,0,4,3,2);await K.erase(h,{entityIds:[face(h,[0,0,1])]});say('open box thickened inward',[res(await K.offset(h,{mode:'wall',faceIds:K.query(h).faceIds(),distance:-.1})),st(h),'expect '+(24-3.8*2.8*1.9).toFixed(5)]);
  const h2=new K.Model();await box(h2,0,0,0,4,3,2);say('closed box thickened',res(await K.offset(h2,{mode:'wall',faceIds:K.query(h2).faceIds(),distance:-.1})));}
{ // push stops
  const m=new K.Model();await box(m,0,0,0,4,3,2);const r=await K.draw.rectangle(m,{corners:[[1,1,2],[2,1,2],[2,2,2],[1,2,2]]});const f=r.created.faces[0];
  for(const d of [-1,-2,-2.5]){const x=await K.offset(m,{mode:'push',faceIds:[f],distance:d},{dryRun:true});say('push a window '+d,res(x));}
  const t=face(m,[0,0,1],[.5,.5,2]);say('push the whole top past the bottom',res(await K.offset(m,{mode:'push',faceIds:[t],distance:-3},{dryRun:true})));
  const two=new K.Model();await box(two,0,0,0,4,3,1);await box(two,0,0,3,4,3,1);const g=face(two,[0,0,1],[2,1,1]);say('push up through a gap into the next slab',[1.5,2,2.5,4].length+'');for(const d of [1.5,2,2.5,3,4])say('  gap push '+d,[res(await K.offset(two,{mode:'push',faceIds:[g],distance:d},{dryRun:true}))]);}
{ // sweep on curves, level frame
  for(const [n,up] of [['level arc',false],['upright arc, turned level by hand',true]]){const m=new K.Model();const p=await K.draw.line(m,{points:[[-.2,0,-.2],[.2,0,-.2],[.2,0,.2],[-.2,0,.2]],closed:true});const l=await K.draw.arcTwoPoint(m,{start:[0,0,0],end:[4,0,0],bulge:[2,2,0]});say('sweep '+n,[res(await K.sweep(m,{profileFaceId:p.created.faces[0],pathEdgeIds:l.value.edgeIds})),st(m),(Math.PI*2*.16).toFixed(5)]);if(!up)continue;}
  const m=new K.Model();const p=await K.draw.line(m,{points:[[-.2,0,-.2],[.2,0,-.2],[.2,0,.2],[-.2,0,.2]],closed:true});const l1=await K.draw.line(m,{points:[[0,0,0],[0,3,0]]});const a=await K.draw.arcTwoPoint(m,{start:[0,3,0],end:[2,5,0],bulge:[2-Math.SQRT2,3+Math.SQRT2,0]});say('sweep line then arc',[res(await K.sweep(m,{profileFaceId:p.created.faces[0],pathEdgeIds:[...l1.value.halfEdgeIds,...a.value.edgeIds]})),st(m),(.16*(3+Math.PI)).toFixed(5)]);
  const c=new K.Model();const pc=await K.draw.line(c,{points:[[1.8,0,-.2],[2.2,0,-.2],[2.2,0,.2],[1.8,0,.2]],closed:true});say('revolve as a sweep round a full circle',[res(await K.revolve(c,{profile:{kind:'face',faceId:pc.created.faces[0]},axis:{from:[0,0,0],to:[0,0,1]},degrees:360})),st(c),(Math.PI*4*.16).toFixed(5)]);
  const k=new K.Model();const pk=await K.draw.circle(k,{center:[0,0,0],radius:.2,normal:[0,1,0]});const lk=await K.draw.line(k,{points:[[0,0,0],[0,4,0],[4,4,0]]});say('round profile round a corner',[res(await K.sweep(k,{profileFaceId:pk.created.faces[0],pathEdgeIds:lk.value.halfEdgeIds})),st(k),(Math.PI*.04*8).toFixed(5)]);}
{ // draw: three-point arc, polygon, divided edge, mirrored placement in STEP
  const m=new K.Model();say('three-point arc',res(await K.draw.arc(m,{start:[0,0,0],through:[1,1,0],end:[2,0,0]})));
  const e=new K.Model();const b=await box(e,0,0,0,4,3,2);const id=edge(e,[0,0,2],[4,0,2]);const c0=K.query(e).counts();const r=await K.draw.points(e,{points:[[1,0,2],[2,0,2],[3,0,2]]});say('points on a box edge',[res(r),c0,K.query(e).counts(),st(e)]);
  const g=K.query(e).edgeIds().length;const mm=new K.Model();await box(mm,0,0,0,4,3,2);const s=await K.writeStep?.([{model:mm,matrix:[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]).catch?.(x=>x.message);say('STEP of a mirrored placement',s?Object.keys(s).join():'no writeStep in main entry');
  const u=new K.Model();await box(u,0,0,0,4,3,2);const t=await K.transformEntities(u,{entityIds:K.query(u).faceIds(),matrix:{elements:[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}});say('transformEntities mirror',res(t));
  const all=K.query(u).edgeIds()[0];say('edge record',K.query(u).edge(all));say('soft edge erase?', 'n/a');}
{ // booleans: keep the cutter, several operands, faceted answer
  const cyl=async(m,x,y,z,r,h)=>K.draw.cuboid(m,{base:{kind:'sector',center:[x,y,z],rim:[x+r,y,z],normal:[0,0,1],sweepDegrees:360},height:h});
  const a=new K.Model();await box(a,0,0,0,4,3,2);const b=new K.Model();await box(b,1,1,-1,1,1,4);const c=new K.Model();await cyl(c,3,1.5,-1,.5,4);
  const s1=await K.subtract(a,{other:b}),s2=await K.subtract(a,{other:c});say('cut by two solids, one round',[res(s1),s1.value,s2.value,st(a),st(b)]);
  const i=new K.Model();await box(i,0,0,0,4,3,2);const x=await K.intersect(i,{other:b});say('split: the part inside the cutter',[res(x),st(i)]);
  const w=new K.Model();await cyl(w,0,0,0,2,3);const w2=new K.Model();await cyl(w2,1.5,0,-1,2,5);const z=await K.unite(w,{other:w2});say('two round solids',[res(z),z.value]);
  const tilt=new K.Model();await cyl(tilt,0,0,0,1,6);await K.move(tilt,{matrix:kmat2(new M4().makeRotationX(1))});const wall=new K.Model();await cyl(wall,0,0,-1,2,6);const cl=wall.clone();const y=await K.subtract(wall,{other:tilt});say('oblique cylinder from cylinder',[res(y),y.value]);const y2=await K.subtract(cl,{other:tilt},{exactOnly:true});say('the same, exact only',res(y2));}
function kmat2(m){return {elements:Array.from(m.elements)};}
