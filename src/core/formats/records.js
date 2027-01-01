// The depth of a document, and the ranges of the numbers in it that Plumbline and the kernel read: the limits `depth`,
// `magnitude` and `ranges` of docs/designs/D008-security-privacy.md. How records join up is for the kernel to check.

const TURN = 2 * Math.PI + 1e-9,
    ROUNDING = 1e-6;
const number = (v) => typeof v === 'number',
    positive = (v) => number(v) && v > 0,
    turn = (v) => number(v) && Math.abs(v) <= TURN;
const point = (v) => Array.isArray(v) && v.length === 3 && v.every(number),
    length = (v) => Math.hypot(...v);
const vector = (v) => point(v) && length(v) > 0,
    direction = (v) => point(v) && Math.abs(length(v) - 1) <= ROUNDING;

/** What each member of a curve (by its `type`) or a surface record (by its `kind`) must be. */
const CURVES = new Map(
    Object.entries({
        arc: {
            center: point,
            normal: direction,
            refAxis: direction,
            radius: positive,
            startAngle: number,
            sweepAngle: turn,
        },
        ellipse: { center: point, axisU: vector, axisV: vector, startAngle: number, sweepAngle: turn },
    }),
);
const SURFACES = new Map(
    Object.entries({
        plane: { normal: direction, offset: number },
        line: { point, direction },
    }),
);

/** The first thing in a document that is nested too deeply or out of range: { path, limit: the limit it passes, if one }, or null. */
export function recordProblem(data, limits) {
    const found = walk(data, '', 1, false);
    return found && { ...found, path: found.path.reverse().join('.') };

    /** `read`: whether these are values that Plumbline or the kernel reads, and not notes beside them. */
    function walk(value, name, depth, read) {
        if (number(value))
            return read && !(Math.abs(value) <= limits.magnitude) ? { limit: 'magnitude', path: [] } : null;
        if (!value || typeof value !== 'object') return null;
        if (depth > limits.depth) return { limit: 'depth', path: [] };
        return Array.isArray(value) ? inList(value, name, depth, read) : inRecord(value, name, depth, read);
    }
    function inList(list, name, depth, read) {
        for (let i = 0; i < list.length; i++) {
            const inside = list[i] === null && read ? { path: [] } : walk(list[i], name, depth + 1, read);
            if (inside) {
                inside.path.push(i);
                return inside;
            }
        }
        return null;
    }
    function inRecord(record, name, depth, read) {
        const starts = (key) => (depth === 1 && key === 'insts') || (name === 'mesh' && key === 'mesh');
        for (const key in record) {
            const inside = walk(record[key], key, depth + 1, read || starts(key));
            if (inside) {
                inside.path.push(key);
                return inside;
            }
        }
        return read ? shapeProblem(record) : null;
    }
}

/** The first member of a curve or a surface record that is not what it must be, as `walk` answers it. */
function shapeProblem(record) {
    const shape = CURVES.get(record.type) ?? SURFACES.get(record.kind);
    for (const key in shape) if (!shape[key](record[key])) return { path: [key] };
    return null;
}
