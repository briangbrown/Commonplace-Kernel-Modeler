import { parseValue, formatLength } from '../D013/grammar.mjs';
const c={length:'m',precision:3,decimal:','},p={...c,decimal:'.'};
for (const [t,k,x] of [['[3,0,2]','point',c],['[3;0;2]','point',c],['[3,5;0;2]','point',c],[',10','pair',c],[';10','pair',c],['8, 10','pair',c],['8,10,','pair',c],['8,10','pair',p],["8',10",'pair',{...p,length:'ftin'}],['6:12','angle',p],['1.200','length',c],['1.200','length',p]]) console.log(t,k,x.decimal,JSON.stringify(parseValue(t,[k],x)));
for (const [l,n,v] of [['m',3,2.4],['ft',2,6.25*.3048],['cm',1,2.4],['mm',1,2.4],['ftin',4,.0254/64],['ftin',4,75.5*.0254]]) console.log(l,formatLength(v,{length:l,precision:n,decimal:'.'}));
