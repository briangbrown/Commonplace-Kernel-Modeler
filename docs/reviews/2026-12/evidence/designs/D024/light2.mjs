import {evalp} from './light.mjs'; import {enc} from './color.mjs';
const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)};
const P=(d,b)=>({s:.54,g:.24,I:.45,B:.11,d,b});
const r=evalp(P(unit([-.3,-.75,1]),[1,0,0]));console.log(Object.entries(r.v).map(([k,x])=>k+' '+enc(x)).join(' '),'min pair',r.min.toFixed(3),r.pairs,'max any dir',r.mx.toFixed(3),'shadow on S',r.shade.toFixed(2),'on top',r.shadeTop.toFixed(2));
// sun stepped through the sky, back light kept at the same angle from the sun's compass direction (112 degrees)
const a0=Math.atan2(-.75,-.3);let worst=[0];for(let alt=0;alt<=90;alt+=5)for(let az=0;az<360;az+=15){const t=az*Math.PI/180,h=alt*Math.PI/180,d=[Math.cos(h)*Math.cos(t),Math.cos(h)*Math.sin(t),Math.sin(h)],u=t-a0,b=[Math.cos(u),Math.sin(u),0];const m=evalp(P(d,b)).mx;if(m>worst[0])worst=[m,alt,az]}console.log('brightest face, any direction, any sun',worst);
