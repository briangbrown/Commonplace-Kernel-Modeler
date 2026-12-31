const base=process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/';
const K=await import(base+'kernel/index.js'); const St=await import(base+'kernel-step/index.js');
await K.loadKernel({writer:'abcdefghijkm'});
const must=(r,w)=>{if(!r.ok)throw new Error(w+': '+r.error?.code+' '+r.error?.message);return r};
const paint=(m,c)=>{const s=structuredClone(K.saveModel(m));for(const f of s.mesh.faces){const x=c(f.id);if(x)f.color=x}const r=must(K.loadModel({format:s.format,formatVersion:s.formatVersion,mesh:s.mesh},{tolerances:'keep'}),'load');return r.model};
const box=async(x=0)=>{const m=new K.Model();must(await K.draw.cuboid(m,{base:{kind:'rectangle',corners:[[x,0,0],[x+4,0,0],[x+4,3,0],[x,3,0]]},height:2}),'box');return m};
const m=await box();const red=paint(m,()=>'#ff0000'),blue=paint(m,()=>'#0000ff');
const p=await K.paperModel(red);console.log('paper ok',p.ok,'keys',Object.keys(p).join(),'fills',(JSON.stringify(p).match(/#ff0000/g)||[]).length);
for(const opt of [{},{printColors:false},{colors:false}]){try{const pp=K.paperPages?K.paperPages(p,opt):null;console.log('pages',JSON.stringify(opt),(JSON.stringify(pp)?.match(/#ff0000/g)||[]).length)}catch(e){console.log(String(e).slice(0,120))}}
const T=[1,0,0,0,0,1,0,0,0,0,1,0,6,0,0,1];
const w=St.writeStep([{model:red,name:'a'},{model:blue,name:'b',matrix:T}],{name:'x'});console.log('step ok',w.ok,'styled',(w.text.match(/STYLED_ITEM/g)||[]).length,(w.text.match(/COLOUR_RGB[^;]*/g)||[]));
console.log('styles',Object.keys(K).filter(k=>/style|paper|view/i.test(k)).join());
const bodies=[{model:m},{model:m,matrix:T}];
for(const style of ['technical','diagrammatic']){const v=K.viewDrawing(bodies,{direction:[-1,1,-0.8],style,faceColors:(f,b)=>b?'#0000ff':'#ff0000'});const j=JSON.stringify(v);console.log(style,'red',(j.match(/#ff0000/g)||[]).length,'blue',(j.match(/#0000ff/g)||[]).length)}
const c=new K.Model();must(await K.draw.circle?.(c,{center:[0,0,0],normal:[0,0,1],radius:1})??{ok:false,error:{}},'circle');const f=K.query(c).faceIds()[0];must(await K.offset(c,{mode:'push',faceIds:[f],distance:2}),'push');
const cc=paint(c,()=>'#00ff00');const wc=St.writeStep([{model:cc}],{name:'x'});console.log('cyl faces',K.query(c).faceIds().length,'styled',(wc.text.match(/STYLED_ITEM/g)||[]).length,'orig colored',K.query(c).faceIds().filter(i=>K.query(c).face(i).color).length);
