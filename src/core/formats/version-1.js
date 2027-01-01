// Version 1 of the file format, as Plumbline has written it since its first day: its shape and its rules.
// Frozen (docs/designs/D011-file-format.md): nothing is added to it. Any member that is not named here refuses the file.

/** The shape, made with the schema library `z`. The kernel's records are checked by records.js and by the kernel. */
export function version1(z) {
    const id = z.string().regex(/^[\w-]{1,64}$/);
    const part = {
        mesh: z.looseObject({}),
        colors: z.array(z.tuple([z.string(), z.string().regex(/^#[0-9a-f]{6}$/i)])),
    };
    return z.strictObject({
        app: z.literal('plumbline'),
        version: z.literal(1),
        units: z.enum(['ftin', 'm', 'mm']),
        root: z.strictObject(part),
        defs: z.array(z.strictObject({ id, name: z.string(), ...part })),
        insts: z.array(z.strictObject({ id, defId: id, matrix: z.array(z.number()).length(16) })),
        generator: z.unknown().optional(), // the build that wrote it (D006)
        requires: z.strictObject({ kernel: z.string().regex(/^\d+\.\d+\.\d+$/) }).optional(), // the reader has obeyed it
    });
}

/** Where a document of that shape breaks a rule of D010, as a path, or null. */
export function ruleProblem({ root, defs, insts }) {
    const ids = new Set(['root']),
        definitions = new Set(defs.map((d) => d.id));
    const repeats = (id) => ids.size === ids.add(id).size;
    for (const [i, d] of defs.entries()) if (repeats(d.id)) return `defs.${i}.id`;
    for (const [i, { id, defId, matrix: m }] of insts.entries()) {
        if (repeats(id)) return `insts.${i}.id`;
        if (!definitions.has(defId)) return `insts.${i}.defId`;
        const determinant =
            m[0] * (m[5] * m[10] - m[9] * m[6])
            - m[4] * (m[1] * m[10] - m[9] * m[2])
            + m[8] * (m[1] * m[6] - m[5] * m[2]);
        if (m[3] !== 0 || m[7] !== 0 || m[11] !== 0 || m[15] !== 1 || determinant === 0) return `insts.${i}.matrix`;
    }
    for (const [at, { colors }] of [['root', root], ...defs.map((d, i) => [`defs.${i}`, d])])
        if (new Set(colors.map(([face]) => face)).size < colors.length) return `${at}.colors`;
    return null;
}
