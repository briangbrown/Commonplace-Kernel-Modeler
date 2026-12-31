// Makes a parametrised copy of the acceptance suite: ROOT, VW, VH, COV via environment.
import fs from 'node:fs';
let s = fs.readFileSync(process.env.PLUMBLINE + '/tests/acceptance.mjs','utf8');
const rep=(a,b)=>{ if(!s.includes(a)) throw new Error('missing '+a); s=s.replace(a,()=>b); };
rep("const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');","const root = process.env.ROOT;");
rep("viewport: { width: 1360, height: 860 }","viewport: { width: +(process.env.VW||1360), height: +(process.env.VH||860) }, deviceScaleFactor: +(process.env.DPR||1)");
rep("const pageErrors = [];","const pageErrors = []; if (process.env.COV) await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: false });");
rep("await browser.close();","if (process.env.COV) fs.writeFileSync(process.env.COV, JSON.stringify((await page.coverage.stopJSCoverage()).filter(e=>/app\\.js/.test(e.url)))); await browser.close();");
fs.writeFileSync('suite.mjs', s);
// coverage: V8 forgets a page's scripts on navigation, so take a snapshot before every goto
s = fs.readFileSync('suite.mjs','utf8');
rep("const pageErrors = [];", `const covAll = []; if (process.env.COV) { const g = page.goto.bind(page); page.goto = async (...a) => { covAll.push(...(await page.coverage.stopJSCoverage()).filter((e) => /app\\.js/.test(e.url))); await page.coverage.startJSCoverage({ resetOnNavigation: false }); return g(...a); }; }\nconst pageErrors = [];`);
rep("JSON.stringify((await page.coverage.stopJSCoverage()).filter(e=>/app\\.js/.test(e.url)))","JSON.stringify([...covAll, ...(await page.coverage.stopJSCoverage()).filter(e=>/app\\.js/.test(e.url))])");
fs.writeFileSync('suite.mjs', s);
