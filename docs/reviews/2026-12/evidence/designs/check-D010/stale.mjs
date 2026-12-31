const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
await K.loadKernel({ writer: 'abcdefghijkl' })
const must=(r,w)=>{if(!r?.ok)throw new Error(w+' '+r?.error?.code+' '+r?.error?.message);return r}
async function box(m,w,d,h){const r=must(await K.draw.rectangle(m,{corners:[[0,0,0],[w,0,0],[w,d,0],[0,d,0]]}),'rect');must(await K.offset(m,{mode:'push',faceIds:[r.created.faces[0]],distance:h}),'push')}
const m=new K.Model();await box(m,4,3,2)
const l=must(await K.draw.line(m,{points:[[2,0,2],[2,3,2]]}).catch(e=>({error:e})),'line')
const nf=l.created.faces[0]; const q=K.query(m)
const colors=new Map([[nf,'#f00']])
const e=q.face(nf).edgeIds.map(x=>q.edgeIdOf(x)).find(x=>{const p=q.edge(x);return JSON.stringify(p).includes('')&&l.created.halfEdges.some(h=>q.edgeIdOf(h)===x)&&q.edge(x).faceIds?.length===2&&q.edge(x).faceIds.every(f=>l.became.faces.some(b=>b.face===f))})
const r=must(await K.erase(m,{entityIds:[e]}),'erase')
console.log('new face',nf,'removed',r.removed.faces,'became',JSON.stringify(r.became.faces))
console.log('kindOf stale',K.query(m).kindOf(nf))
// app.js Tx.followColors, copied, run on this result
const before=colors, after=new Map(before)
for (const b of r.became.faces){ if(b.kind==='removed')continue; if(!after.has(b.face)){const src=(b.from||[]).find(f=>before.has(f)); if(src)after.set(b.face,before.get(src))}}
for (const b of r.became.faces) if(b.kind==='removed')after.delete(b.face)
console.log('colors after', [...after], 'live faces', K.query(m).faceIds().includes(nf))
