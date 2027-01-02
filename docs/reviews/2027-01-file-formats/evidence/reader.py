# Reads a Plumbline file with the standard library of Python alone, written from FORM.md and not from the modules in JavaScript.
# It prints a hash of every record and display part, which check.mjs compares with its own. Run: python3 reader.py <file> …
import hashlib, json, math, struct, sys, zipfile

def cbor(b):
    at = 0
    def take(n):
        nonlocal at
        if at + n > len(b): raise ValueError('cut off')
        at += n
        return b[at - n:at]
    def item():
        first = take(1)[0]
        kind, low = first >> 5, first & 31
        if kind == 7:
            if low in (20, 21, 22): return {20: False, 21: True, 22: None}[low]
            return struct.unpack({25: '>e', 26: '>f', 27: '>d'}[low], take({25: 2, 26: 4, 27: 8}[low]))[0]
        n = low if low < 24 else int.from_bytes(take({24: 1, 25: 2, 26: 4, 27: 8}[low]), 'big')
        if kind == 0: return n
        if kind == 1: return -1 - n
        if kind == 2: return take(n)
        if kind == 3: return take(n).decode('utf-8')
        if kind == 4: return [item() for _ in range(n)]
        if kind == 5: return {item(): item() for _ in range(n)}
        raise ValueError('a tag')
    value = item()
    if at != len(b): raise ValueError('bytes left over')
    return value

GAP = object()
DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'
def base36(n):
    text = ''
    while True:
        n, d = divmod(n, 36)
        text = DIGITS[d] + text
        if not n: return text

def running(steps):
    out, at = [], 0
    for s in steps: at += s; out.append(at)
    return out

def records(form):
    heads, places, counts, column = form
    texts, last = [], {}
    for place, count in zip(running(places), counts):
        if count is not None: last[place] = last.get(place, 0) + count
        texts.append(heads[place] if count is None else heads[place] + base36(last[place]))
    def rows(col, n):
        kind = col[0]
        if kind == 't': return [texts[p] for p in running(col[1])]
        if kind == 'v': return col[1]
        if kind == 'w':
            w, all_items = col[1], rows(col[2], col[1] * n)
            return [[all_items[k * n + i] for k in range(w)] for i in range(n)]
        if kind == 'l':
            all_items, at, out = rows(col[2], sum(col[1])), 0, []
            for size in col[1]: out.append(all_items[at:at + size]); at += size
            return out
        if kind == 'm':
            total, at, out = sum(col[1]), 0, []
            pairs = list(zip(rows(col[2], total), rows(col[3], total)))
            for size in col[1]: out.append(dict(pairs[at:at + size])); at += size
            return out
        if kind == 's':
            out = [{} for _ in range(n)]
            for name, inner in col[1].items():
                if inner[0] == 'g':
                    has = [i for i in range(n) if inner[1][i // 8] >> (i % 8) & 1]
                    inner = inner[2]
                else: has = range(n)
                for i, value in zip(has, rows(inner, len(has))): out[i][name] = value
            return out
        raise ValueError('an unknown kind ' + str(kind))
    return rows(column, 1)[0]

def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def unit(v): d = math.sqrt(sum(x * x for x in v)) or 1; return [x / d for x in v]
def single(x): return struct.unpack('>f', struct.pack('>f', x))[0]
def on_curve(c, t):
    if c['type'] == 'arc':
        a, u = c['startAngle'] + t * c['sweepAngle'], c['refAxis']
        v = cross(c['normal'], u)
        return [c['center'][k] + c['radius'] * (math.cos(a) * u[k] + math.sin(a) * v[k]) for k in range(3)]
    if c['type'] == 'ellipse':
        a = c['startAngle'] + t * c['sweepAngle']
        u, v = c['axisU'], c['axisV']
        return [c['center'][k] + math.cos(a) * u[k] + math.sin(a) * v[k] for k in range(3)]
    p, s = c['controls'], 1 - t
    return [s ** 3 * p[0][k] + 3 * s * s * t * p[1][k] + 3 * s * t * t * p[2][k] + t ** 3 * p[3][k] for k in range(3)]

def drawing(part, mesh):
    half, verts, faces = mesh['halfEdges'], mesh['vertices'], mesh['faces']
    h_at, v_at = {h['id']: i for i, h in enumerate(half)}, {v['id']: i for i, v in enumerate(verts)}
    points = [list(v['position']) for v in verts]
    stored = [part[5][i:i + 3] for i in range(0, len(part[5]), 3)]
    edges, curved, inner = running(part[0]), running(part[2]), {}
    for e, count, way in zip(curved, part[3], part[4]):
        h = half[edges[e]]
        twin = half[h_at[h['twin']]] if h.get('twin') is not None else None
        if way: between = [on_curve(h.get('curve') or twin['curve'], (i if way == 1 else count - 1 - i) / (count - 1)) for i in range(1, count - 1)]
        else: between, stored = stored[:count - 2], stored[count - 2:]
        places = list(range(len(points), len(points) + count - 2))
        points += between
        inner[edges[e]] = places
        if twin: inner[h_at[h['twin']]] = places[::-1]
    points += stored
    def arc(h):
        c = half[h].get('curve') or (half[h_at[half[h]['twin']]].get('curve') if half[h].get('twin') is not None else None)
        return c['center'] if c and c['type'] == 'arc' else None
    def outline(face):
        out = [] # (place of the point, center, place of its mate)
        for loop in [face['outerLoop']] + list(face.get('innerLoops') or []):
            walk, h = [], h_at[loop]
            while h not in walk: walk.append(h); h = h_at[half[h]['next']]
            for i, h in enumerate(walk):
                start, end = v_at[half[walk[i - 1]]['vertex']], v_at[half[h]['vertex']]
                after = walk[(i + 1) % len(walk)]
                here, there = [start] + inner.get(h, []) + [end], [end] + inner.get(after, []) + [v_at[half[after]['vertex']]]
                out += [(p, arc(h), p) for p in here[1:-1]]
                out.append((end, arc(h), here[-2]) if arc(h) else (end, arc(after), there[1]))
        return out
    patterns, steps = [], part[8]
    for size, lag in zip(part[6], part[7]):
        own, steps, lag = list(steps[:3 * size]), steps[3 * size:], [1, 6][lag]
        for i in range(lag, len(own)): own[i] += own[i - lag]
        patterns.append(own)
    drawn = {}
    def place(ring, corner): return ring[corner][0] if corner < len(ring) else corner - len(ring)
    for f, p, way in zip(running(part[9]), part[10], part[11]):
        ring, corners, total = outline(faces[f]), [], [0, 0, 0]
        for i in range(0, len(patterns[p]), 3):
            three = patterns[p][i:i + 3]
            at = [points[place(ring, c)] for c in three]
            a, b, c = [[single(x) for x in point] for point in at]
            total = [s + x for s, x in zip(total, cross([b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]))]
            for c, x in zip(three, at):
                n = None
                if way:
                    center, mate = ring[c][1], points[ring[c][2]] if way > 2 else x
                    n = unit([(x[k] + mate[k]) / 2 - center[k] for k in range(3)])
                    if way % 2 == 0: n = [-v for v in n]
                corners.append((x, n))
        drawn[faces[f]['id']] = [(x, n or unit(total)) for x, n in corners]
    at_vertex = at_corner = 0
    for f, count, triangles in zip(running(part[12]), part[13], part[14]):
        ring, normals = outline(faces[f]), []
        places = [points[place(ring, c)] for c in running(part[15][at_vertex:at_vertex + count])]
        own = part[16][2 * at_vertex:2 * (at_vertex + count)]
        for u, v in zip(running(own[0::2]), running(own[1::2])):
            u, v = u / 32767, v / 32767
            z = 1 - abs(u) - abs(v)
            if z < 0: u, v = (1 - abs(v)) * (1 if u >= 0 else -1), (1 - abs(u)) * (1 if v >= 0 else -1)
            normals.append(unit([u, v, z]))
        drawn[faces[f]['id']] = [(places[v], normals[v]) for v in running(part[17][at_corner:at_corner + 3 * triangles])]
        at_vertex += count; at_corner += 3 * triangles
    soft = set(running(part[1]))
    lines = [[half[e]['id'], i in soft, [points[v_at[half[h_at[half[e]['twin']]]['vertex']]]] + [points[p] for p in inner.get(e, [])] + [points[v_at[half[e]['vertex']]]]] for i, e in enumerate(edges)]
    return {'faces': drawn, 'edges': lines}

def write(value, out):
    """One byte for the type, then the value: the form in which check.mjs hashes records too."""
    if value is None: out.append(b'n')
    elif value is True or value is False: out.append(b't' if value else b'f')
    elif isinstance(value, (int, float)): out.append(b'd' + struct.pack('>d', value))
    elif isinstance(value, str): data = value.encode(); out.append(b's' + struct.pack('>I', len(data)) + data)
    elif isinstance(value, (list, tuple)):
        out.append(b'l' + struct.pack('>I', len(value)))
        for x in value: write(x, out)
    else:
        out.append(b'm' + struct.pack('>I', len(value)))
        for name in sorted(value, key=lambda n: n.encode()): write(name, out); write(value[name], out)
    return out

def main(path):
    z, result = zipfile.ZipFile(path), {}
    def checked(name, expected):
        data = z.read(name)
        if hashlib.sha256(data).hexdigest() != expected: raise ValueError(name + ' has another hash')
        return data
    manifest = json.loads(z.read('manifest.json'))
    listed = {e['path']: e for e in manifest['entries']}
    document = records(cbor(checked('document', listed['document']['sha256'])))
    contents = {d['version']: d['sha256'] for d in document['definitions'].values()}
    for d in document['definitions'].values(): del d['sha256']
    result['document'] = hashlib.sha256(b''.join(write(document, []))).hexdigest()
    names = z.namelist()
    for label, expected in contents.items():
        record = records(cbor(checked('content/' + label, expected)))
        result['content/' + label] = hashlib.sha256(b''.join(write(record, []))).hexdigest()
        name = 'display/' + label
        if name in names:
            own, kernel, rule, part = cbor(z.read(name))
            if own.hex() != expected or rule != 1: raise ValueError(name + ' belongs to another content')
            result[name] = drawing(part, record['mesh'])
    for name in names:
        if name.startswith('assets/'): checked(name, name[7:])
    return result

if __name__ == '__main__':
    for path in sys.argv[1:]: print(json.dumps(main(path)))
