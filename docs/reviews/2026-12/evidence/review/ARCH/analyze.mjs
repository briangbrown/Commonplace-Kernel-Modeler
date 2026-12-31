// Static analysis of app.js for the ARCH review. Read-only: it parses a byte-identical copy
// (tc/app.js, sha256 checked below) with the TypeScript compiler API and writes analysis.json.
//   node analyze.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire(process.env.PLUMBLINE + '/');
const ts = require('typescript');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const REPO_APP = process.env.PLUMBLINE + '/app.js';
const FILE = path.join(HERE, 'tc/app.js');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
if (sha(REPO_APP) !== sha(FILE)) throw new Error('tc/app.js is not a byte-identical copy of the repository app.js');

const text = fs.readFileSync(FILE, 'utf8');
const lines = text.split('\n');
if (lines.at(-1) === '') lines.pop();

/* ── sections ── */
const sections = [];
lines.forEach((l, i) => {
    const m = l.match(/^\/\* ─+ (\d+)\. (.+?) ─+ \*\/$/);
    if (m) sections.push({ n: +m[1], title: m[2], start: i + 1 });
});
sections.unshift({ n: 0, title: 'Header and import', start: 1 });
sections.forEach((s, i) => { s.end = i + 1 < sections.length ? sections[i + 1].start - 1 : lines.length; s.lines = s.end - s.start + 1; });
const sectionOf = (line) => sections.findLast((s) => line >= s.start).n;

/* ── program ── */
const program = ts.createProgram([FILE], {
    allowJs: true, checkJs: false, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [], skipLibCheck: true,
});
const checker = program.getTypeChecker();
const sf = program.getSourceFile(FILE);
const lineOf = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
const startLine = (n) => lineOf(n.getStart(sf));
const endLine = (n) => lineOf(n.getEnd());
const K = ts.SyntaxKind;

/* ── module-level bindings ── */
const bindings = new Map();   // declaration node → record
const byName = new Map();
function addBinding(name, node, kind, init) {
    let value = 'other';
    if (kind === 'function') value = 'function';
    else if (kind === 'class') value = 'class';
    else if (kind === 'import') value = 'import';
    else if (init) {
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) value = 'function';
        else if (ts.isObjectLiteralExpression(init)) value = 'object';
        else if (ts.isArrayLiteralExpression(init)) value = 'array';
        else if (ts.isNewExpression(init)) value = 'new ' + init.expression.getText(sf);
        else if (ts.isNumericLiteral(init) || ts.isStringLiteral(init) || init.kind === K.NullKeyword || init.kind === K.TrueKeyword || init.kind === K.FalseKeyword || ts.isPrefixUnaryExpression(init)) value = 'primitive';
        else if (ts.isCallExpression(init)) value = 'call ' + init.expression.getText(sf).slice(0, 30);
        else if (ts.isPropertyAccessExpression(init)) value = 'alias ' + init.getText(sf);
        else value = K[init.kind];
    }
    const rec = { name, kind, value, line: startLine(node), section: sectionOf(startLine(node)), refs: 0, refSections: {}, writes: 0 };
    bindings.set(node, rec); byName.set(name, rec);
}
for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) for (const el of st.importClause.namedBindings.elements) addBinding(el.name.text, el, 'import');
    else if (ts.isFunctionDeclaration(st)) addBinding(st.name.text, st, 'function');
    else if (ts.isClassDeclaration(st)) addBinding(st.name.text, st, 'class');
    else if (ts.isVariableStatement(st)) {
        const kind = st.declarationList.flags & ts.NodeFlags.Const ? 'const' : st.declarationList.flags & ts.NodeFlags.Let ? 'let' : 'var';
        for (const d of st.declarationList.declarations) {
            if (ts.isIdentifier(d.name)) addBinding(d.name.text, d, kind, d.initializer);
            else throw new Error('destructured module-level binding at line ' + startLine(d));
        }
    }
}

/* ── top-level statements, by kind and section ── */
const topStatements = sf.statements.map((st) => ({ kind: K[st.kind], start: startLine(st), end: endLine(st), section: sectionOf(startLine(st)) }));

/* ── helpers ── */
const isFunctionLike = (n) => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n) || ts.isConstructorDeclaration(n);
function enclosingFunction(n) { for (let p = n.parent; p; p = p.parent) if (isFunctionLike(p)) return p; return null; }
function isReference(id) {
    const p = id.parent;
    if (ts.isPropertyAccessExpression(p) && p.name === id) return false;
    if (ts.isPropertyAssignment(p) && p.name === id) return false;
    if ((ts.isMethodDeclaration(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p) || ts.isPropertyDeclaration(p)) && p.name === id) return false;
    if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isClassDeclaration(p)) && p.name === id) return false;
    if (ts.isBindingElement(p)) return p.initializer === id;
    if (ts.isImportSpecifier(p)) return false;
    if (ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false;
    return true;
}
function moduleBindingOf(id) {
    let sym = ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id);
    if (!sym) return { kind: 'unresolved' };
    for (const d of sym.declarations || []) {
        if (d.getSourceFile() === sf) { const b = bindings.get(d); return b ? { kind: 'module', b } : { kind: 'local' }; }
    }
    const files = [...new Set((sym.declarations || []).map((d) => path.basename(d.getSourceFile().fileName)))];
    return { kind: 'global', lib: files.some((f) => /^lib\.dom/.test(f)) ? 'dom' : files.some((f) => /^lib\./.test(f)) ? 'es' : files.join(','), name: sym.name };
}
/** The root identifier of a.b.c / a[b].c / a.b().c chains. */
function rootIdentifier(e) {
    for (;;) {
        if (ts.isIdentifier(e)) return e;
        if (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) || ts.isCallExpression(e) || ts.isNonNullExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression;
        else return null;
    }
}

/* ── walk ── */
const refs = [];            // { name, line, from, to, evalTime, fn }
const globals = [];         // { name, lib, line, section }
const kUses = [];           // { member, line, section, fn }
const qCalls = [];          // { method, recv, line, section }
const writes = [];          // { root, target, how, line, section }
const functions = [];
const statementsPerLine = new Map();
const declared = [];        // local declared names (variables and parameters)
const MUTATORS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'set', 'delete', 'add', 'clear', 'copy', 'sort', 'fill']);

function fnName(n) {
    if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n)) {
        let name = n.name?.getText(sf) || '?';
        if (ts.isGetAccessor(n)) name = 'get ' + name;
        const owner = ownerName(n.parent);
        return owner ? `${owner}.${name}` : name;
    }
    if (ts.isConstructorDeclaration(n)) return `${n.parent.name?.text}.constructor`;
    const p = n.parent;
    if (ts.isVariableDeclaration(p) && p.initializer === n) return p.name.getText(sf);
    if (ts.isPropertyAssignment(p)) { const owner = ownerName(p.parent); return (owner ? owner + '.' : '') + p.name.getText(sf).replace(/^'|'$/g, ''); }
    if (ts.isBinaryExpression(p) && p.right === n && p.operatorToken.kind === K.EqualsToken) return p.left.getText(sf);
    if (ts.isCallExpression(p)) {
        const callee = p.expression.getText(sf);
        const a0 = p.arguments[0];
        if (/addEventListener$/.test(callee) && a0 && ts.isStringLiteral(a0)) return `${callee.replace(/\.addEventListener$/, '')} on '${a0.text}'`;
        return `(callback to ${callee.length > 40 ? callee.slice(0, 40) + '…' : callee})`;
    }
    return '(anonymous)';
}
function ownerName(obj) {
    if (!obj) return '';
    if (ts.isClassDeclaration(obj)) return obj.name.text;
    if (ts.isObjectLiteralExpression(obj)) {
        const p = obj.parent;
        if (ts.isVariableDeclaration(p)) return p.name.getText(sf);
        if (ts.isBinaryExpression(p) && p.right === obj) return p.left.getText(sf);
        if (ts.isPropertyAssignment(p)) { const o = ownerName(p.parent); return (o ? o + '.' : '') + p.name.getText(sf); }
        if (ts.isReturnStatement(p) || ts.isParenthesizedExpression(p) || ts.isCallExpression(p) || ts.isArrowFunction(p)) return '';
    }
    return '';
}
const BRANCH = new Set([K.IfStatement, K.ConditionalExpression, K.ForStatement, K.ForOfStatement, K.ForInStatement, K.WhileStatement, K.DoStatement, K.CaseClause, K.CatchClause]);
const NEST = new Set([K.IfStatement, K.ForStatement, K.ForOfStatement, K.ForInStatement, K.WhileStatement, K.DoStatement, K.SwitchStatement, K.TryStatement]);
function measureFunction(fn) {
    let cc = 1, maxDepth = 0, nested = 0, statements = 0;
    const visit = (n, depth) => {
        if (n !== fn && isFunctionLike(n)) { nested++; return; }
        if (BRANCH.has(n.kind)) cc++;
        if (ts.isBinaryExpression(n) && [K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken].includes(n.operatorToken.kind)) cc++;
        let d = depth;
        if (NEST.has(n.kind)) {
            // `else if` is one more branch, not one more level
            const elseIf = ts.isIfStatement(n) && ts.isIfStatement(n.parent) && n.parent.elseStatement === n;
            if (!elseIf) d = depth + 1;
            maxDepth = Math.max(maxDepth, d);
        }
        if (ts.isStatement(n) && !ts.isBlock(n)) statements++;
        ts.forEachChild(n, (c) => visit(c, d));
    };
    ts.forEachChild(fn, (c) => visit(c, 0));
    const s = startLine(fn), e = endLine(fn);
    return { name: fnName(fn), start: s, end: e, loc: e - s + 1, chars: fn.getEnd() - fn.getStart(sf), cc, maxDepth, nested, statements, params: fn.parameters?.length ?? 0, section: sectionOf(s), async: !!(ts.getCombinedModifierFlags(fn) & ts.ModifierFlags.Async) };
}

function visit(n) {
    if (isFunctionLike(n)) functions.push(measureFunction(n));
    if (ts.isStatement(n) && !ts.isBlock(n) && n.parent && !ts.isSourceFile(n) ) {
        const l = startLine(n);
        statementsPerLine.set(l, (statementsPerLine.get(l) || 0) + 1);
    }
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name) && !bindings.has(n)) {
        declared.push({ name: n.name.text, what: ts.isParameter(n) ? 'param' : 'var', line: startLine(n) });
    }
    if (ts.isIdentifier(n) && isReference(n)) {
        const r = moduleBindingOf(n);
        const line = startLine(n), from = sectionOf(line);
        if (r.kind === 'module') {
            const fn = enclosingFunction(n);
            r.b.refs++; r.b.refSections[from] = (r.b.refSections[from] || 0) + 1;
            refs.push({ name: r.b.name, line, from, to: r.b.section, evalTime: !fn, bkind: r.b.kind, bvalue: r.b.value });
        } else if (r.kind === 'global') globals.push({ name: r.name, lib: r.lib, line, section: from, evalTime: !enclosingFunction(n) });
        else if (r.kind === 'unresolved') globals.push({ name: n.text, lib: 'unresolved', line, section: from, evalTime: !enclosingFunction(n) });
    }
    // kernel namespace uses: K.x, K.draw.x, K[expr]
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'K' && moduleBindingOf(n.expression).kind === 'module') {
        let member = n.name.text, node = n;
        if (member === 'draw' && ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n) { member = 'draw.' + n.parent.name.text; node = n.parent; }
        const call = ts.isCallExpression(node.parent) && node.parent.expression === node ? node.parent : ts.isNewExpression(node.parent) && node.parent.expression === node ? node.parent : null;
        const dry = !!call && /dryRun:\s*true/.test(call.getText(sf));
        const fn = enclosingFunction(n);
        kUses.push({ member: dry ? member + ' (dryRun)' : member, line: startLine(n), section: sectionOf(startLine(n)), fn: fn ? fnName(fn) : '(module level)' });
    }
    if (ts.isElementAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'K') {
        const fn = enclosingFunction(n);
        kUses.push({ member: `[${n.argumentExpression.getText(sf)}]`, line: startLine(n), section: sectionOf(startLine(n)), fn: fn ? fnName(fn) : '(module level)' });
    }
    // query calls: <recv>.method(...) where recv is q, rq, or ends in .q
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const recv = n.expression.expression.getText(sf);
        if (/^(q|rq)$/.test(recv) || /\.q$/.test(recv)) qCalls.push({ method: n.expression.name.text, recv, line: startLine(n), section: sectionOf(startLine(n)) });
        // mutating method calls on module-level state
        const root = rootIdentifier(n.expression.expression);
        if (root && MUTATORS.has(n.expression.name.text)) {
            const r = moduleBindingOf(root);
            if (r.kind === 'module' && r.b.kind !== 'import') writes.push({ root: r.b.name, target: n.expression.expression.getText(sf), how: '.' + n.expression.name.text + '()', line: startLine(n), section: sectionOf(startLine(n)) });
        }
    }
    // assignments to module-level state
    const assignOps = [K.EqualsToken, K.PlusEqualsToken, K.MinusEqualsToken, K.AsteriskEqualsToken, K.SlashEqualsToken, K.QuestionQuestionEqualsToken, K.BarBarEqualsToken, K.AmpersandAmpersandEqualsToken];
    const recordWrite = (lhs, how) => {
        if (ts.isArrayLiteralExpression(lhs)) { lhs.elements.forEach((e) => recordWrite(e, how)); return; }
        const root = rootIdentifier(lhs);
        if (!root) return;
        const r = moduleBindingOf(root);
        if (r.kind === 'module' && r.b.kind !== 'import') { if (lhs === root) r.b.writes++; writes.push({ root: r.b.name, target: lhs.getText(sf), how, line: startLine(lhs), section: sectionOf(startLine(lhs)) }); }
    };
    if (ts.isBinaryExpression(n) && assignOps.includes(n.operatorToken.kind)) recordWrite(n.left, n.operatorToken.getText(sf));
    if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && [K.PlusPlusToken, K.MinusMinusToken].includes(n.operator)) recordWrite(n.operand, '++/--');
    if (ts.isDeleteExpression(n)) recordWrite(n.expression, 'delete');
    ts.forEachChild(n, visit);
}
visit(sf);

/* ── line statistics ── */
const lens = lines.map((l) => l.length);
const iconLines = new Set(); lines.forEach((l, i) => { if (i + 1 >= 2383 && i + 1 <= 2402) iconLines.add(i + 1); });
const lineStats = (pred) => {
    const xs = lens.filter((_, i) => pred(i + 1)).slice().sort((a, b) => a - b);
    const q = (p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
    return { count: xs.length, max: xs.at(-1), mean: +(xs.reduce((s, v) => s + v, 0) / xs.length).toFixed(1), median: q(0.5), p90: q(0.9), p99: q(0.99),
        over100: xs.filter((v) => v > 100).length, over120: xs.filter((v) => v > 120).length, over160: xs.filter((v) => v > 160).length, over200: xs.filter((v) => v > 200).length, over300: xs.filter((v) => v > 300).length };
};
const blank = lines.filter((l) => !l.trim()).length;
const commentOnly = lines.filter((l) => /^\s*(\/\/|\/\*|\*)/.test(l)).length;
const longest = lens.map((v, i) => ({ line: i + 1, len: v })).sort((a, b) => b.len - a.len).slice(0, 25);

/* ── comments and type annotations ── */
const jsdocBlocks = (text.match(/\/\*\*/g) || []).length;
const typeTags = (text.match(/@(param|returns?|type|typedef|template|callback)\b/g) || []).length;
const lineComments = (text.match(/(^|[^:'"`])\/\/[^\n]*/g) || []).length;

/* ── aggregation ── */
const N = sections.map((s) => s.n);
const matrix = Object.fromEntries(N.map((a) => [a, Object.fromEntries(N.map((b) => [b, 0]))]));
const matrixNames = {};
for (const r of refs) {
    if (r.bkind === 'import') continue;
    matrix[r.from][r.to]++;
    if (r.from !== r.to) ((matrixNames[`${r.from}->${r.to}`] ||= {})[r.name] = (matrixNames[`${r.from}->${r.to}`][r.name] || 0) + 1);
}
const importUse = {};
for (const r of refs) if (r.bkind === 'import') ((importUse[r.name] ||= {})[r.from] = (importUse[r.name][r.from] || 0) + 1);
const by = (arr, keyFn) => { const o = {}; for (const x of arr) { const k = keyFn(x); o[k] = (o[k] || 0) + 1; } return o; };
const nest = (arr, k1, k2) => { const o = {}; for (const x of arr) { const a = k1(x), b = k2(x); (o[a] ||= {})[b] = (o[a][b] || 0) + 1; } return o; };

const out = {
    file: { lines: lines.length, bytes: Buffer.byteLength(text), blank, commentOnly },
    sections,
    topStatementsBySection: nest(topStatements, (s) => s.section, (s) => s.kind),
    bindings: [...bindings.values()],
    bindingsBySection: nest([...bindings.values()], (b) => b.section, (b) => b.kind),
    bindingsByKind: by([...bindings.values()], (b) => b.kind),
    bindingsByValue: by([...bindings.values()].filter((b) => b.kind === 'const' || b.kind === 'let'), (b) => b.value.split(' ')[0]),
    matrix, matrixNames, importUse,
    evalTimeCrossRefs: refs.filter((r) => r.evalTime && r.from !== r.to && r.bkind !== 'import').map((r) => ({ name: r.name, line: r.line, from: r.from, to: r.to })),
    globalsBySection: nest(globals, (g) => g.lib, (g) => g.section),
    globalsDom: nest(globals.filter((g) => g.lib === 'dom'), (g) => g.name, (g) => g.section),
    globalsEs: by(globals.filter((g) => g.lib === 'es'), (g) => g.name),
    globalsOther: globals.filter((g) => g.lib !== 'dom' && g.lib !== 'es'),
    kUses, kBySection: nest(kUses, (k) => k.section, (k) => k.member), kByMember: by(kUses, (k) => k.member), kByFn: nest(kUses, (k) => k.fn, (k) => k.member),
    qCalls: { total: qCalls.length, bySection: by(qCalls, (c) => c.section), byMethod: by(qCalls, (c) => c.method), bySectionMethod: nest(qCalls, (c) => c.section, (c) => c.method) },
    writes: { byRootSection: nest(writes, (w) => w.root, (w) => w.section), list: writes },
    functions: functions.sort((a, b) => b.loc - a.loc),
    statementsPerLine: by([...statementsPerLine.values()], (v) => v >= 6 ? '6+' : String(v)),
    maxStatementsOnALine: [...statementsPerLine.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
    declaredNameLengths: by(declared, (d) => d.name.length >= 4 ? '4+' : String(d.name.length)),
    declaredOneLetter: by(declared.filter((d) => d.name.length === 1), (d) => d.name),
    lineStats: { all: lineStats(() => true), withoutIconData: lineStats((l) => !iconLines.has(l)) }, longest,
    comments: { jsdocBlocks, typeTags, lineComments },
    refsRaw: refs.map((r) => [r.name, r.line]), globalsRaw: globals.map((g) => [g.name, g.lib, g.line]), qCallsRaw: qCalls.map((c) => [c.method, c.line]),
};
fs.writeFileSync(path.join(HERE, 'analysis.json'), JSON.stringify(out, null, 1));
console.log('wrote analysis.json:', lines.length, 'lines;', bindings.size, 'module-level bindings;', functions.length, 'functions;', refs.length, 'references to module-level bindings;', kUses.length, 'K.* uses;', qCalls.length, 'query calls');
