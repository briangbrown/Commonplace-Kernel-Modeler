// Which kernel names Plumbline uses, read from its source, and which of them the cases really call.
// A name is written as it is reached: 'offset', 'draw.line', 'query().face', 'Model.clone', 'writeStep'.
//
// It reads text, not the program. A use of `K` that it cannot read is refused. The functions of a query, a
// tessellation and a model are found by their names wherever they are written, whatever holds the object.
// Not seen are: a script that never names the kernel and gets a model or a query only as an argument, under a name other
// than `q` and without a step of `tx.k` or `one`; such a function reached by a name computed at run time; one of SHARED
// taken without calling it; which object a name belongs to, when two of them have it (it counts for one); and the fields
// that a result carries.

const KERNEL = '@commonplace-technologies/';
/** Results whose own functions the application calls. */
const RESULTS = ['query', 'tessellate'];
/** Functions named like fields that the application reads of its parts and of a verb's result. They count where they are called. */
const SHARED = ['model', 'vertices'];
/** The kernel's plain objects, whose members are used one by one, like `K.draw`. */
const isGroup = (value) => !!value && [Object.prototype, null].includes(Object.getPrototypeOf(Object(value)));

/** The kernel exports in src/packages.ts: [{ from, name, as }], where the name '*' is a whole package. */
export function kernelImports(entry) {
    const found = [];
    for (const [statement, all, some, from] of entry.matchAll(
        /export\s*(?:\*\s*as\s+(\w+)|\{([^}]*)\})\s*from\s*'([^']+)'/g,
    )) {
        if (!from.startsWith(KERNEL)) continue;
        if (all) {
            found.push({ from, name: '*', as: all });
            continue;
        }
        for (const part of some.split(',').filter((p) => p.trim())) {
            const [, name, as = name] = part.match(/^\s*(\w+)(?:\s+as\s+(\w+))?\s*$/) ?? [];
            if (!name) throw new Error(`cannot read this export of src/packages.ts: ${statement}`);
            found.push({ from, name, as });
        }
    }
    if (new Set(found.map((f) => f.from)).size !== new Set(entry.match(new RegExp(`'${KERNEL}[^']*'`, 'g'))).size)
        throw new Error('src/packages.ts names a kernel package in a statement that this cannot read');
    return found;
}

/** The names of the objects that Plumbline gets from the kernel, made here from an empty model: [{ prefix, name, isFunction }]. */
function resultNames(K) {
    const found = [];
    for (const [prefix, make] of /** @type {[string, () => object][]} */ ([
        ['query().', () => K.query(new K.Model())],
        ['tessellate().', () => K.tessellate(new K.Model())],
        ['tessellate().frame().', () => K.tessellate(new K.Model()).frame({ curvature: false, faceDebug: false })],
        ['Model.', () => new K.Model()],
    ])) {
        let object = null;
        try {
            object = make();
        } catch {
            /* an upgrade took away what makes it, so its names are gone with it */
        }
        for (let at = object; at && at !== Object.prototype; at = Object.getPrototypeOf(at))
            for (const name of Object.getOwnPropertyNames(at))
                if (name !== 'constructor')
                    found.push({ prefix, name, isFunction: typeof object[name] === 'function' });
    }
    return found;
}

/** The names of one entry of a kernel package, sorted. Those of the main entry include the members that Plumbline reaches through it. */
export function entryNames(entry, exported) {
    const names = Object.keys(exported);
    if (entry === `${KERNEL}kernel`) {
        for (const name of [...names])
            if (isGroup(exported[name])) names.push(...Object.keys(exported[name]).map((key) => `${name}.${key}`));
        names.push(...resultNames(exported).map(({ prefix, name }) => prefix + name));
    }
    return [...new Set(names)].sort();
}

/** The names among these that belong to a verb, which has refusal codes. */
export const verbsAmong = (names, K) =>
    names.filter((name) => {
        try {
            return !!K.refusalCodes(name);
        } catch {
            return false;
        }
    });

/** The ways in which a script gets the kernel. Each calls it K. */
const GETS = [
    /import\s*\{(?<names>[^}]*)\}\s*from\s*'\.\/packages\.ts';/, // app.js
    /import \* as K from '@commonplace-technologies\/kernel';/, // the worker
    /\{ kernel: K\b[^}]*\}: \{ kernel: KernelModule\b[^}]*\}/, // the adapter, which is given it
];
/**
 * How a script works on a kernel object without naming the kernel: the model and the query of a part, what the adapter
 * hands out, and a step of an edit, whose function gets the model.
 */
const HELD = /\.q\b|[{,]\s*q\s*[,}:=]|(?<![\w$])q\??\.\w|\.model\s*\??\.|\.\s*(?:query|modelOf|newModel|one|k)\(/;
/** An import of types alone, which is gone when the script runs. */
const TYPES = /^import type [^;]*;/gm;

/**
 * Whether a script of the application gets the kernel, or works on what it made, and so has to be read by kernelUses().
 * One that gets the kernel in a way that is not listed above is refused, because its calls would be missing from the
 * suite and nothing would say so.
 */
export function reachesKernel(file, source) {
    const code = source.replace(TYPES, '');
    const gets = GETS.some((way) => /(?<![\w$])K\b/.test(code.match(way)?.[0] ?? ''));
    // what is left without those ways, the one place that names the type of the kernel, and the imports of that name
    const rest = GETS.reduce((text, way) => text.replace(new RegExp(way, 'g'), ''), code)
        .replace(/export type KernelModule = typeof Kernel;/, '')
        .replace(/^import \{[^}]*\} from '\.[^']*';$/gm, '');
    const another = /\bKernelModule\b|\btypeof Kernel\b|[\w$\])]\??\.K\b/.test(rest),
        unnamed = !gets && /@commonplace-technologies\/|(?<![\w$.])K\b/.test(rest);
    if (another || unnamed) throw new Error(`${file} gets the kernel in a way that the contract suite cannot read`);
    return gets || HELD.test(code);
}

/**
 * The kernel names that a script of the application uses. `gone` holds names that the kernel no longer has, and that
 * are therefore not found by looking at the kernel. Those of a result count wherever the name is written, fields too,
 * so a common one such as `id` can count for another object's.
 */
export function kernelUses(source, imports, K, gone = []) {
    const uses = new Set();
    const way = GETS.map((w) => source.match(w)).find(Boolean);
    if (!way && !HELD.test(source)) throw new Error('cannot find how this script gets the kernel');
    const names = way?.groups?.names.split(',').map((n) => n.trim()) ?? ['K'];
    const single = imports.filter((i) => i.name !== '*').map((i) => i.as);
    for (const name of names) if (single.includes(name)) uses.add(name);
    if (!names.includes('K') || names.some((n) => / as /.test(n)))
        throw new Error('the application imports the kernel under another name than K');

    /** Whether a plain object of this name lost members. The members of a model are listed like that too, but are not reached through `K.Model`. */
    const goneFrom = (first) => first !== 'Model' && gone.some((name) => name.startsWith(`${first}.`));

    // Besides its import, the kernel is passed on whole only to the adapter, which is read too, and to the test hook.
    const code = source
        .replace(way?.[0] ?? '', '')
        .replace(TYPES, '')
        .replace(/create(?:Kernel|Geometry|Models)\(\{ kernel: K\b/g, '')
        .replace(/window\.plumbline = \{\s*K,/, '');
    const refuse = (at) => {
        throw new Error(
            `cannot tell which kernel names this line uses: ${code.slice(code.lastIndexOf('\n', at) + 1, code.indexOf('\n', at)).trim()}`,
        );
    };
    for (const { index, 0: text, 1: first, 2: second, 3: variable } of code.matchAll(
        /(?<![\w$])K\b(?:\s*\??\.\s*(\w+)(?:\s*\??\.\s*(\w+))?|\[(\w+)\])?/g,
    )) {
        if (variable) {
            for (const key of lookedUp(code.slice(0, index), variable) ?? refuse(index)) uses.add(key);
            continue;
        }
        if (!first || (isGroup(K[first]) && !second)) refuse(index);
        const inGroup = second && (isGroup(K[first]) || goneFrom(first));
        if (inGroup) uses.add(`${first}.${second}`);
        if (!inGroup || gone.includes(first)) uses.add(first);
        const end = index + text.length;
        const member =
            !second && code[end] === '(' && code.slice(closing(code, end) + 1).match(/^\s*\??\.\s*(\w+)\s*\(/);
        if (member) uses.add(`${first}().${member[1]}`);
    }

    // Queries: on anything called .q, and on the variables that hold one. What a function makes of one, `a = f(part.q)`, is none.
    const closed = String.raw`\((?:[\w$.[\]]|\([\w$.[\]]*\))*\)`, // a pair of parentheses and what is in it
        held = new RegExp(String.raw`([\w$]+)\s*=\s*(?:K\.query\(|(?:[\w$.[\]]|${closed})+\.q\b(?![\w$.?]))`, 'g');
    const holders = [...code.matchAll(held)].map((m) => m[1]);
    for (const [, name] of code.matchAll(
        new RegExp(`(?:\\.q|(?<![\\w$.])(?:${[...new Set(['q', ...holders])].join('|')}))\\??\\.(\\w+)`, 'g'),
    ))
        if (!/^[xyz]$/.test(name)) uses.add(`query().${name}`); // a point is called q in one place
    for (const [, name] of code.matchAll(/\bmodel\??\.(\w+)\(/g)) uses.add(`Model.${name}`);

    // The same functions by name alone, for an object in a variable, a parameter or a pattern that the lines above miss.
    const all = resultNames(K)
        .filter((r) => r.isFunction && r.prefix !== 'tessellate().frame().')
        .map((r) => [r.prefix, r.name]);
    for (const [, prefix, name] of gone.map((g) => g.match(/^(.*\(\)\.|Model\.)(\w+)$/)).filter(Boolean))
        all.push([prefix, name]);
    for (const [prefix, name] of all) {
        if (all.some(([other]) => uses.has(other + name))) continue;
        const spelled = SHARED.includes(name)
            ? `\\.\\s*${name}\\s*\\(`
            : `\\.\\s*${name}\\b|\\[\\s*(['"\`])${name}\\1\\s*\\]|[{,]\\s*${name}\\s*[,:=}]`;
        if (new RegExp(spelled).test(code)) uses.add(prefix + name);
    }
    return [...uses].sort();
}

/**
 * The names a variable can stand for: the keys of the last object that it was looked up in, as in `{ unite: 'Union' }[kind]`.
 * Null unless that is in the same block or one around it, with no other mention of the variable since.
 */
function lookedUp(before, variable) {
    const found = [...before.matchAll(/\{([^{}]*)\}\[(\w+)\]/g)].filter((m) => m[2] === variable).at(-1);
    if (!found) return null;
    const since = before.slice(found.index + found[0].length);
    if (new RegExp(`\\b${variable}\\b`).test(since)) return null;
    let depth = 0;
    for (const c of since) {
        if (c === '{') depth++;
        else if (c === '}' && --depth < 0) return null;
    }
    return [...found[1].matchAll(/(\w+)\s*:/g)].map((m) => m[1]);
}

/** Where the bracket that opens at `open` closes. */
function closing(code, open) {
    let depth = 0;
    for (let i = open; i < code.length; i++) {
        if (code[i] === '(') depth++;
        else if (code[i] === ')' && --depth === 0) return i;
    }
    throw new Error('a bracket in the application is never closed');
}

/** The function behind a name, or undefined. */
export function lookUp(kernel, name) {
    const { K } = kernel;
    const [, owner, member] = name.match(/^(\w+)\(\)\.(\w+)$/) ?? [];
    if (owner) return K.Model && K[owner]?.(new K.Model())[member];
    if (name.startsWith('Model.')) return K.Model?.prototype[name.slice(6)];
    return kernel[name] ?? name.split('.').reduce((at, key) => at?.[key], K);
}

/** The same kernel, which also notes the name of every function that is called through it, and of every other value that is read. */
export function recorded(kernel) {
    const called = new Set();
    /** An object whose functions are noted under a prefix. They run on the object itself. */
    const members = (object, prefix) =>
        new Proxy(object, {
            get(target, key) {
                const value = Reflect.get(target, key);
                return typeof value === 'function'
                    ? (...args) => {
                          called.add(prefix + String(key));
                          return value.apply(target, args);
                      }
                    : value;
            },
        });
    const wrap = (value, name) => {
        if (typeof value !== 'function') return value;
        return new Proxy(value, {
            apply(target, self, args) {
                called.add(name);
                const result = Reflect.apply(target, self, args);
                return RESULTS.includes(name) ? members(result, `${name}().`) : result;
            },
            construct(target, args) {
                called.add(name);
                const made = Reflect.construct(target, args);
                if (name === 'Model') {
                    // the kernel needs the model itself, so its own function is noted in place
                    const { clone } = made;
                    Object.defineProperty(made, 'clone', {
                        value: (...args) => {
                            called.add('Model.clone');
                            return clone.apply(made, args);
                        },
                    });
                }
                return made;
            },
        });
    };
    const each = (object, prefix = '') => {
        const copy = {};
        for (const [key, value] of Object.entries(object)) {
            const name = prefix + key,
                noted = isGroup(value) ? each(value, `${name}.`) : wrap(value, name);
            Object.defineProperty(copy, key, {
                enumerable: true,
                get() {
                    if (typeof value !== 'function') called.add(name);
                    return noted;
                },
            });
        }
        return copy;
    };
    const { K, ...rest } = kernel;
    return { kernel: Object.assign(each(rest), { K: each(K) }), called };
}
