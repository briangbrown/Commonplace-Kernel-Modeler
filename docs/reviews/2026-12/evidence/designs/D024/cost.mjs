// Cost of finding the two triangles beside each segment, for one definition of 400 boxes (2,400 faces), synthetic.
const P=[];const quad=(a,b,c,d)=>P.push(...a,...b,...c,...a,...c,...d);
for(let i=0;i<400;i++){const x=(i%20)*2,y=Math.floor(i/20)*2,v=(a,b,c)=>[x+a,y+b,c];quad(v(0,0,0),v(0,1,0),v(1,1,0),v(1,0,0));quad(v(0,0,1),v(1,0,1),v(1,1,1),v(0,1,1));quad(v(0,0,0),v(1,0,0),v(1,0,1),v(0,0,1));quad(v(1,0,0),v(1,1,0),v(1,1,1),v(1,0,1));quad(v(1,1,0),v(0,1,0),v(0,1,1),v(1,1,1));quad(v(0,1,0),v(0,0,0),v(0,0,1),v(0,1,1));}
const p=Float32Array.from(P);
function run(){const t=performance.now();const ids=new Map(),idx=new Int32Array(p.length/3);let n=0;for(let i=0;i<p.length;i+=3){const k=Math.round(p[i]*1e4)+','+Math.round(p[i+1]*1e4)+','+Math.round(p[i+2]*1e4);let j=ids.get(k);if(j===undefined)ids.set(k,j=n++);idx[i/3]=j;}
const m=new Map();for(let i=0;i<idx.length;i+=3)for(let e=0;e<3;e++){const a=idx[i+e],b=idx[i+(e+1)%3],o=idx[i+(e+2)%3],k=a<b?a*n+b:b*n+a;const L=m.get(k);if(L)L[1]=o;else m.set(k,[o,-1]);}return [performance.now()-t,m.size];}
const r=[];for(let i=0;i<9;i++)r.push(run()[0]);console.log('triangles',p.length/9,'mesh edges',run()[1],'first',r[0].toFixed(1),'median',r.sort((a,b)=>a-b)[4].toFixed(1),'ms');
