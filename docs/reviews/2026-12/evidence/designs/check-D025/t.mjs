const f=(ui,b)=>new Intl.Locale(ui,{region:new Intl.Locale(b[0]).maximize().region}).toString()
console.log(f('en',['de-DE','en-US']))
const d=new Date(Date.UTC(2026,11,3,14,5));for(const l of ['en-US','en-GB','en-DE'])console.log(l,new Intl.DateTimeFormat(l,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(d),new Intl.DateTimeFormat(l,{dateStyle:'short',timeZone:'UTC'}).format(d))
