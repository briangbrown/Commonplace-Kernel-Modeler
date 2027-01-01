// Checks how the code under src/ hangs together (D002, ADR-0025). `npm run check:code` runs it.
// src/layers.json lists the layers, lowest first, and what each may import. It also holds the baseline: what is still
// tolerated, each with the work item that removes it. The check fails on a violation that the baseline does not hold,
// and on an entry that is no longer true, so the baseline cannot keep what was repaired.
//
// The rules, by the names that the baseline uses:
//   ending                 a script ends in .js or .ts: another ending would hide it from this check
//   layer                  each script lies in the folder of a layer
//   import                 an import names a file of a layer in plain text, and no `/// <reference>` stands in for one
//   imports <layer>        a layer imports only the layers that its entry lists, for types too
//   past the index         it imports another layer through the file index of that layer
//   package <name>         it imports only the packages that its entry lists
//   starts by itself       nothing imports a script that the browser starts
//   circle                 no file loads itself through others: then the order in which modules load would matter
//   runs anywhere          base and core use ECMAScript and the names in SHARED, and get clock and chance from the host
//   only declares          importing a module starts nothing and reads no page; at the top level it calls only HARMLESS
//   no state in a module   no `let`, and no constant, class or import whose members the file changes
//
// It reads each file alone, with the names resolved by the compiler, and knows no types. So it cannot see everything:
// a module's map that is handed to a function and changed there, a member that a loop or a destructuring sets, or that
// push.call() changes, a method that changes an imported object, a store that a function of its own makes, a live object
// that arrives as an argument, or a type in a comment. Nor does it see that an imported name is a schema, so as a module
// loads z.optional(Id) is accepted for it, and Id.optional() is not. The rest of rules 3 and 4 of D002 is for tests that
// run the modules, which come with D002-4: every module imported in Node, and two cores side by side.
import fs from 'node:fs';
import path from 'node:path';
import { SyntaxKind } from 'typescript/ast';
import * as is from 'typescript/ast/is';
import { API, ModuleKind, ModuleResolutionKind, ScriptTarget } from 'typescript/sync';

const LIST = 'src/layers.json';
const SCRIPT = /\.[cm]?[jt]sx?$/i;
const ENDING = /(?:\.d)?\.[jt]s$/;
const WORK_ITEM = /^D\d{3}-\d+$/;
const RUNS_IN = ['anywhere', 'page', 'node'];

/** What the page and Node both have, though ECMAScript does not: base and core may use it. Keep it short. */
const SHARED = ['Blob', 'TextDecoder', 'TextEncoder', 'structuredClone', 'URL'];
/** What may be called as a module loads, besides the builders of schemas: it starts nothing, and keeps nothing. */
const HARMLESS = /^(?:Object\.(?:freeze|keys|values|entries|fromEntries)|Math\.\w+|Symbol)$/;
const HARMLESS_NEW = /^(?:Map|Set)$/;
/** The one exception of ADR-0025 (D6): the switch that has to come before the first schema. */
const SWITCH = { module: 'src/base/schema/library', statement: 'z.config({ jitless: true });' };

const CHANGES = /^(?:set|add|delete|clear|push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)$/;
const CHANGES_ARGUMENT =
    /^(?:Object\.(?:assign|definePropert(?:y|ies)|setPrototypeOf)|Reflect\.(?:set|deleteProperty|defineProperty))$/;

/** @typedef {import('typescript/ast').Node} Node */
/**
 * @typedef {{ id: string, path: string, imports: string[], packages: string[], runsIn: string, free?: string, starts?: string[] }} Layer
 * As in D002. `free` names the work item that ends a layer to which no rule applies, whose path is then one script.
 * `starts` are the scripts that the browser starts, which therefore do something as they load.
 */
/**
 * @typedef {{ file: string, name: string, layer: Layer, source: any, starts: boolean,
 *   add: (node: Node, rule: string, text: string) => void, addAt: (position: number, rule: string, text: string) => void }} Module
 */

const withoutEnding = (file) => file.replace(ENDING, '');
/** The folder below src/ that a layer is in: base, core, client or hosts. */
const groupOf = (layer) => layer.path.split('/')[1];

/** What is wrong with the list itself. Its order alone rules out a circle of layers. */
const listProblems = (layers) =>
    layers.flatMap((layer, i) =>
        [
            ...layer.imports.map((id) => listedImport(layer, id, layers.slice(0, i))),
            !RUNS_IN.includes(layer.runsIn) && `runs in "${layer.runsIn}", which is none of ${RUNS_IN.join(', ')}`,
            'free' in layer && !WORK_ITEM.test(layer.free) && 'is free, and names no work item that ends it',
            ...(['base', 'core'].includes(groupOf(layer)) ? placeProblems(layer) : []),
        ]
            .filter(Boolean)
            .map((text) => `the layer ${layer.id} ${text}`),
    );
function listedImport(layer, id, earlier) {
    const other = earlier.find((l) => l.id === id);
    if (!other) return `lists ${id}, which is no earlier layer`;
    const past = groupOf(other) === 'core' && groupOf(layer) !== 'core' && id !== 'core.api';
    return past && `lists ${id}: client and hosts reach the core through core.api alone`;
}
const placeProblems = ({ runsIn, packages }) => [
    runsIn !== 'anywhere' && 'has to run anywhere, like all of base and core',
    packages.some((p) => /^(?:three|node:)/.test(p)) && 'may list neither three.js nor Node',
];

/** What the list names, though the script is gone: an exception would wait there for the next file of that name. */
const goneFromList = (layers, modules) =>
    layers.flatMap((layer) => {
        const own = modules.filter((m) => m.layer === layer).map((m) => m.name);
        return [
            ...(layer.starts ?? []).filter((s) => !own.includes(s)).map((s) => `starts ${s}, which is no script of it`),
            layer.free && !own.length && 'is free, and its script is gone. Take it out',
        ]
            .filter(Boolean)
            .map((text) => `the layer ${layer.id} ${text}`);
    });

/** The layer of a script, by its path without the ending. The longest path that fits names it. */
function layerOf(layers, name) {
    const inside = (l) => (l.free ? name === l.path : name.startsWith(`${l.path}/`));
    return layers.filter(inside).sort((a, b) => b.path.length - a.path.length)[0];
}

/** Calls `see` for a node and everything in it, unless `see` answers false. */
function walk(node, see) {
    if (see(node) !== false) node.forEachChild((child) => walk(child, see));
}

/* ───────────── Imports ───────────── */

const literal = (node) => (node && is.isStringLiteralLikeNode(node) ? node.text : null);

/** The module that a node imports: { spec, loads }, where `spec` is null when it cannot be read, or null for no import. */
function importOf(node) {
    if (is.isImportDeclaration(node))
        return {
            spec: literal(node.moduleSpecifier),
            loads: node.importClause?.phaseModifier !== SyntaxKind.TypeKeyword,
        };
    if (is.isExportDeclaration(node) && node.moduleSpecifier)
        return { spec: literal(node.moduleSpecifier), loads: !node.isTypeOnly };
    if (is.isImportEqualsDeclaration(node)) return { spec: null, loads: true };
    if (is.isImportTypeNode(node))
        return { spec: is.isLiteralTypeNode(node.argument) ? literal(node.argument.literal) : null, loads: false };
    // on demand, when everything else has loaded
    if (is.isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword)
        return { spec: literal(node.arguments[0]), loads: false };
    return null;
}

const allows = (packages, spec) =>
    packages.some((p) => p === spec || spec.startsWith(p.endsWith(':*') ? p.slice(0, -1) : `${p}/`));
const packageOf = (spec) => spec.split('/', spec.startsWith('@') ? 2 : 1).join('/');

/** Why a module may not import `spec`, as [rule, text], or null. `target` is the path that it names, if it is a file. */
function importFault(from, spec, target, layers) {
    if (from.free) return null;
    if (!target)
        return allows(from.packages, spec)
            ? null
            : [`package ${packageOf(spec)}`, `${from.id} may not import the package ${spec}`];
    const to = layerOf(layers, target) ?? layers.find((l) => l.path === target);
    if (!to) return ['import', `${spec} is in no layer`];
    if (to === from) return null;
    if (!from.imports.includes(to.id)) return [`imports ${to.id}`, `${from.id} may not import ${to.id}: ${spec}`];
    return target === `${to.path}/index`
        ? null
        : ['past the index', `${to.id} is imported through its index, and not by ${spec}`];
}

/** Checks the imports of a module, and answers the files that it loads before itself: [{ target, node }]. */
function checkImports(module, layers) {
    const loaded = [];
    walk(module.source, (node) => {
        const found = importOf(node);
        if (!found) return;
        const { spec, loads } = found;
        if (spec === null) {
            module.add(node, 'import', 'the name of what is imported has to stand here in plain text');
            return;
        }
        const target = spec.startsWith('.')
            ? withoutEnding(path.posix.join(path.posix.dirname(module.file), spec))
            : null;
        const fault = importFault(module.layer, spec, target, layers);
        if (fault) module.add(node, ...fault);
        if (layers.some((l) => l.starts?.includes(target)))
            module.add(node, 'starts by itself', `the browser starts ${spec}, so nothing may import it`);
        if (loads && target) loaded.push({ target, node });
    });
    checkReferences(module);
    return loaded;
}

/** Refuses `/// <reference …>`: it is an import by another name, and one for the page's names hides their use in every file. */
function checkReferences({ source, addAt }) {
    for (const { pos } of [
        ...source.referencedFiles,
        ...source.typeReferenceDirectives,
        ...source.libReferenceDirectives,
    ])
        addAt(pos, 'import', 'a module names what it needs in an import, and not in a reference comment');
}

/** Files that load themselves through others. `loads` holds what each module loads, by its name. */
function checkCircles(modules, loads) {
    const reaches = (from, to, seen = new Set()) =>
        from === to
        || (!seen.has(from)
            && seen.add(from)
            && (loads.get(from) ?? []).some(({ target }) => reaches(target, to, seen)));
    for (const module of modules)
        for (const { target, node } of loads.get(module.name))
            if (reaches(target, module.name)) module.add(node, 'circle', `${target} loads this file in turn`);
}

/* ───────────── Names ───────────── */

/** Whether an identifier stands for something, and is not the name of a member, a declaration or a label. */
function isReference(node) {
    const { parent } = node;
    if (is.isShorthandPropertyAssignment(parent)) return true;
    if (is.isLabeledStatement(parent) || is.isBreakOrContinueStatement(parent)) return false;
    if (is.isQualifiedName(parent)) return parent.left === node;
    if (is.isImportTypeNode(parent)) return false;
    const { name, propertyName } = /** @type {any} */ (parent);
    return name !== node && propertyName !== node;
}

const isValue = ({ kind }) => ![SyntaxKind.InterfaceDeclaration, SyntaxKind.TypeAliasDeclaration].includes(kind);

/** Where a name comes from: 'here', 'language', or 'outside' for a name that only a page, Node or a declaration file knows. */
function originOf(symbol, file) {
    const all = symbol?.declarations ?? [];
    if (all.some((d) => d.path === file)) return 'here';
    if (all.some((d) => /\/lib\.[\w.]+\.d\.ts$/.test(d.path))) return 'language';
    return all.length && !all.some(isValue) ? 'here' : 'outside';
}

/** The names that a `declare` in this file claims to be there when it runs. */
function claimedNames(source) {
    const names = [];
    const claims = (statement) => {
        const inside = statement.body?.statements;
        if (inside) inside.forEach(claims);
        else if (is.isVariableStatement(statement))
            names.push(...statement.declarationList.declarations.map((d) => d.name));
        else if (isValue(statement) && statement.name) names.push(statement.name);
    };
    source.statements.filter(isAmbient).forEach(claims);
    return names;
}
const isAmbient = (statement) => !!statement.modifiers?.some((m) => m.kind === SyntaxKind.DeclareKeyword);

/** What the compiler also takes for identifiers, `const` in `as const`. */
const NO_NAMES = ['undefined', 'arguments', 'const'];
/** The names in a module that come from outside, and those that ECMAScript gives: two lists of identifiers. */
function namesOf({ source }, checker) {
    const all = [];
    walk(source, (node) => {
        if (is.isIdentifier(node) && isReference(node)) all.push(node);
    });
    const symbols = checker.getSymbolAtLocation(all);
    const names = { outside: claimedNames(source), language: [] };
    for (const [i, node] of all.entries()) {
        if (NO_NAMES.includes(node.text)) continue;
        const symbol = is.isShorthandPropertyAssignment(node.parent) ? checker.getResolvedSymbol(node) : symbols[i];
        names[originOf(symbol, source.path)]?.push(node);
    }
    names.outside = names.outside.filter((node) => !SHARED.includes(node.text));
    return names;
}

const DATE = ['UTC', 'parse'];
/** Whether a node is the class in `x instanceof Date`. */
const isTestedFor = (node) =>
    is.isBinaryExpression(node.parent)
    && node.parent.operatorToken.kind === SyntaxKind.InstanceOfKeyword
    && node.parent.right === node;
/** Whether a use of a name that ECMAScript gives depends on the time or on chance, or makes code from text. */
function needsHost(node) {
    const { parent, text } = node;
    if (text === 'eval' || text === 'Function') return true;
    if (!['Date', 'Math'].includes(text) || is.isTypeReferenceNode(parent)) return false;
    // whatever is not known to be harmless counts, such as the whole object under another name
    if (is.isPropertyAccessExpression(parent))
        return text === 'Date' ? !DATE.includes(parent.name.text) : parent.name.text === 'random';
    if (text === 'Date') return !(is.isNewExpression(parent) && parent.arguments?.length) && !isTestedFor(node);
    const taken = is.isVariableDeclaration(parent) && is.isObjectBindingPattern(parent.name) && parent.name.elements;
    return !taken || taken.some((e) => e.dotDotDotToken || (e.propertyName ?? e.name).getText() === 'random');
}

function checkNames(module, names) {
    for (const node of names.outside)
        module.add(
            node,
            'runs anywhere',
            `${node.text} is no name of ECMAScript, so it can be missing where this runs`,
        );
    for (const node of names.language.filter(needsHost))
        module.add(
            node,
            'runs anywhere',
            `${node.parent.getText().slice(0, 60)}: clock, chance and code come from the host`,
        );
    walk(module.source, (node) => {
        if (is.isMetaProperty(node) && node.keywordToken === SyntaxKind.ImportKeyword)
            module.add(node, 'runs anywhere', 'import.meta tells where the code runs');
    });
}

/* ───────────── What a module does as it loads, and what it keeps ───────────── */

const DECLARES = new Set([
    SyntaxKind.ImportDeclaration,
    SyntaxKind.ImportEqualsDeclaration, // refused as an import
    SyntaxKind.ExportDeclaration,
    SyntaxKind.ExportAssignment,
    SyntaxKind.InterfaceDeclaration,
    SyntaxKind.TypeAliasDeclaration,
    SyntaxKind.JSTypeAliasDeclaration,
    SyntaxKind.JSImportDeclaration,
    SyntaxKind.FunctionDeclaration,
    SyntaxKind.ClassDeclaration,
    SyntaxKind.VariableStatement,
]);

/**
 * Whether an expression is a schema in the making, or a part of one: z.string().regex(…), with `z` imported, or
 * Id.optional(), with such a constant `Id` of the module. `config` is the switch of the library.
 */
function buildsSchema(node, checker, seen = new Set()) {
    let at = unwrapped(node);
    while (is.isCallExpression(at)) {
        // a method, and not a function that a schema made
        if (!is.isPropertyAccessExpression(at.expression) || at.expression.name.text === 'config') return false;
        at = unwrapped(at.expression);
    }
    if (!is.isIdentifier(at)) return false;
    const from = checker.getSymbolAtLocation(at)?.declarations[0]?.resolve();
    if (!from || seen.has(from)) return false;
    if (isImported(from)) return at.text === 'z';
    return (
        is.isVariableDeclaration(from) && !!from.initializer && buildsSchema(from.initializer, checker, seen.add(from))
    );
}

/** Whether an expression does something when it is reached, beyond making a value. */
function acts(node, checker) {
    if (is.isCallExpression(node)) return !HARMLESS.test(node.expression.getText()) && !buildsSchema(node, checker);
    if (is.isNewExpression(node)) return !HARMLESS_NEW.test(node.expression.getText());
    return (
        is.isTaggedTemplateExpression(node)
        || is.isAwaitExpression(node)
        || is.isClassStaticBlockDeclaration(node)
        || !!changedBy(node)
    );
}

/** What runs when the module loads: everything but types, the insides of functions and the fields of objects to come. */
function checkLoad(module, outside, checker) {
    const firstLine = (node) => node.getText().split('\n')[0].slice(0, 70);
    const see = (node) => {
        if (is.isFunctionLike(node) || is.isTypeNode(node)) return false;
        if (is.isPropertyDeclaration(node) && !node.modifiers?.some((m) => m.kind === SyntaxKind.StaticKeyword))
            return false;
        if (!acts(node, checker) && !outside.has(node)) return true;
        module.add(node, 'only declares', `this runs when the module is imported: ${firstLine(node)}`);
        return false;
    };
    const isSwitch = (s) => module.name === SWITCH.module && s.getText() === SWITCH.statement;
    for (const statement of module.source.statements) {
        if (isAmbient(statement) || isSwitch(statement)) continue;
        if (DECLARES.has(statement.kind)) walk(statement, see);
        else module.add(statement, 'only declares', `this runs when the module is imported: ${firstLine(statement)}`);
    }
}

/** The expression whose member a node changes, or null: `a.b` of `a.b = 1`, `a.b++` and `delete a.b`, `a` of `a.push(1)`. */
function changedBy(node) {
    const member = (e) => (e && (is.isPropertyAccessExpression(e) || is.isElementAccessExpression(e)) ? e : null);
    if (is.isBinaryExpression(node)) return is.isAssignmentOperator(node.operatorToken.kind) ? member(node.left) : null;
    if (is.isPrefixUnaryExpression(node) || is.isPostfixUnaryExpression(node))
        return [SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken].includes(node.operator)
            ? member(node.operand)
            : null;
    if (is.isDeleteExpression(node)) return member(node.expression);
    if (!is.isCallExpression(node)) return null;
    if (CHANGES_ARGUMENT.test(node.expression.getText())) return node.arguments[0] ?? null;
    return is.isPropertyAccessExpression(node.expression) && CHANGES.test(node.expression.name.text)
        ? node.expression.expression
        : null;
}

const WRAPPERS = [
    is.isPropertyAccessExpression,
    is.isElementAccessExpression,
    is.isParenthesizedExpression,
    is.isNonNullExpression,
    is.isAsExpression,
    is.isSatisfiesExpression,
];
const unwrapped = (node) => {
    let at = node;
    while (WRAPPERS.some((wraps) => wraps(at))) at = at.expression;
    return at;
};

/** What has a `this` of its own, outside a class: a function that is no arrow, and a method of an object. */
const OWN_THIS = [
    is.isFunctionDeclaration,
    is.isFunctionExpression,
    is.isMethodDeclaration,
    is.isGetAccessorDeclaration,
    is.isSetAccessorDeclaration,
];
/** The class whose static member `this` stands in, or null. */
function staticClass(node) {
    let at = node;
    while (at.parent && !is.isClassLikeDeclaration(at.parent)) {
        if (OWN_THIS.some((has) => has(at))) return null;
        at = at.parent;
    }
    const isStatic =
        is.isClassStaticBlockDeclaration(at) || at.modifiers?.some((m) => m.kind === SyntaxKind.StaticKeyword);
    return isStatic ? at.parent : null;
}

const isImported = (node) => is.isImportSpecifier(node) || is.isImportClause(node) || is.isNamespaceImport(node);
/** Whether a declaration stands at the top level of its file. */
const isOfModule = (node) => is.isSourceFile((is.isVariableDeclaration(node) ? node.parent.parent : node).parent);

/**
 * The declaration of what an expression begins with, when that outlives a call: a constant, function or class of the
 * module, or an import. Also by a second name. `whole` is true when the expression is that thing, and not a part of it.
 * Null for everything else.
 */
function keptBy(expression, checker, whole = true, seen = new Set()) {
    const start = unwrapped(expression);
    if (start.kind === SyntaxKind.ThisKeyword) return { kept: staticClass(start), whole: start === expression };
    if (!is.isIdentifier(start)) return null;
    let isWhole = whole && start === expression,
        at = checker.getSymbolAtLocation(start)?.declarations[0]?.resolve();
    while (at && is.isBindingElement(at)) {
        at = at.parent.parent;
        isWhole = false;
    }
    if (!at || seen.has(at)) return null;
    if (isImported(at) || isOfModule(at)) return { kept: at, whole: isWhole };
    return is.isVariableDeclaration(at) && at.initializer
        ? keptBy(at.initializer, checker, isWhole, seen.add(at))
        : null;
}

/** Whether `name.add(…)` calls a function of that name, and not the method of a list, a map or a set. */
function ownFunction(node, { kept, whole }) {
    if (!is.isCallExpression(node) || CHANGES_ARGUMENT.test(node.expression.getText())) return false;
    // what an import is cannot be seen here: an action can be called `delete`
    if (isImported(kept)) return true;
    return (
        whole
        && !(is.isVariableDeclaration(kept) && kept.initializer && !is.isObjectLiteralExpression(kept.initializer))
    );
}

function checkState(module, checker) {
    for (const statement of module.source.statements)
        if (
            is.isVariableStatement(statement)
            && !isAmbient(statement)
            && !/^(?:export )?const\b/.test(statement.getText())
        )
            module.add(statement, 'no state in a module', 'only a constant may stand at the top level');
    walk(module.source, (node) => {
        const changed = changedBy(node),
            found = changed && keptBy(changed, checker);
        if (!found?.kept || ownFunction(node, found)) return;
        const whose = isImported(found.kept) ? 'an imported object' : 'an object of the module';
        module.add(node, 'no state in a module', `${whose} is changed: ${node.getText().split('\n')[0].slice(0, 60)}`);
    });
}

/* ───────────── The baseline, and the whole check ───────────── */

/** What the baseline does not cover, and what in it is no longer true. An entry holds a number, so no second violation hides behind the first. */
function compare(found, baseline) {
    const problems = [],
        keyOf = ({ file, rule }) => `${withoutEnding(file)}: ${rule}`;
    const wrong = (entry, text) =>
        problems.push({ file: LIST, line: 1, message: `layers: the baseline entry "${keyOf(entry)}" ${text}` });
    const left = new Map(found.map((f) => [keyOf(f), found.filter((other) => keyOf(other) === keyOf(f))]));
    for (const entry of baseline) {
        const here = left.get(keyOf(entry)) ?? [];
        left.delete(keyOf(entry));
        if (!WORK_ITEM.test(entry.removedBy)) wrong(entry, 'names no work item that removes it');
        if (!here.length) wrong(entry, 'is stale: nothing breaks this rule there. Take it out');
        else if (!(here.length >= entry.count)) wrong(entry, `is stale: lower its count to ${here.length}`);
        else if (here.length > entry.count)
            for (const f of here)
                problems.push({
                    ...f,
                    message: `${f.message} (${here.length} of this kind, and the baseline holds ${entry.count})`,
                });
    }
    return [...problems, ...[...left.values()].flat()].map(({ file, line, message }) => ({ file, line, message }));
}

/** The modules of src/, each with its syntax tree and its layer. A script that has none is reported. */
function modulesOf(root, layers, found) {
    const files = fs
        .readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })
        .map((f) => `src/${f.replaceAll('\\', '/')}`)
        .filter((f) => SCRIPT.test(f))
        .sort();
    const modules = [];
    for (const file of files) {
        const name = withoutEnding(file),
            layer = layerOf(layers, name);
        const refuse = (rule, text) => found.push({ file, line: 1, rule, message: `layers: ${rule}: ${text}` });
        if (!ENDING.test(file)) refuse('ending', 'a script under src/ ends in .js or .ts');
        else if (!layer) refuse('layer', `it is in no layer of ${LIST}`);
        else modules.push({ file, name, layer, starts: !!layer.starts?.includes(name) });
    }
    return modules;
}

/** How the code under src/ breaks the rules of its layers, beyond the baseline: [{ file, line, message }]. */
export function checkStructure(root) {
    const { layers, baseline } = JSON.parse(fs.readFileSync(path.join(root, LIST), 'utf8'));
    const found = [],
        modules = modulesOf(root, layers, found),
        api = new API({});
    try {
        const program = api.createProgram(
            modules.map((m) => path.join(root, m.file)),
            {
                allowJs: true,
                noEmit: true,
                // each file alone, with the names of ECMAScript and no others
                noResolve: true,
                lib: ['lib.es2023.d.ts'],
                types: [],
                target: ScriptTarget.ES2023,
                module: ModuleKind.ESNext,
                moduleResolution: ModuleResolutionKind.Bundler,
            },
        );
        const { checker } = program.getProject(),
            loads = new Map();
        for (const module of modules) {
            const source = program.getSourceFile(path.join(root, module.file));
            module.source = source;
            module.addAt = (position, rule, text) => {
                const line = source.getLineAndCharacterOfPosition(position).line + 1;
                found.push({ file: module.file, line, rule, message: `layers: ${rule}: ${text}` });
            };
            module.add = (node, rule, text) => module.addAt(node.getStart(), rule, text);
            loads.set(module.name, checkImports(module, layers));
            if (module.layer.free) continue;
            const names = namesOf(module, checker);
            if (module.layer.runsIn === 'anywhere') checkNames(module, names);
            if (!module.starts) checkLoad(module, new Set(names.outside), checker);
            checkState(module, checker);
        }
        checkCircles(modules, loads);
    } finally {
        api.close();
    }
    return [
        ...[...listProblems(layers), ...goneFromList(layers, modules)].map((text) => ({
            file: LIST,
            line: 1,
            message: `layers: ${text}`,
        })),
        ...compare(found, baseline),
    ];
}
