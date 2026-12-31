// The helper: everything a panel needs, and no more.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  set(node, props); node.append(...children.filter((c) => c != null)); return node;
}
export function set(node, props) {
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') { if (node[k] !== v) node[k] = v; }
    else if (v == null || v === false) node.removeAttribute(k);
    else if (node.getAttribute(k) !== String(v)) node.setAttribute(k, v);
  }
}
export function list(parent, key, make, update) {
  const nodes = new Map();
  return (items) => {
    const seen = new Set(items.map(key));
    for (const [k, n] of nodes) if (!seen.has(k)) { n.remove(); nodes.delete(k); }
    let at = parent.firstChild;
    for (const item of items) {
      const k = key(item); let n = nodes.get(k);
      if (!n) { n = make(item); nodes.set(k, n); }
      update(n, item);
      if (n === at) at = at.nextSibling; else parent.insertBefore(n, at);
    }
  };
}
import { rows, info } from './model.js';
export function mount(host) {
  const name = el('input', { value: 'Roof', 'aria-label': 'Name' });
  const dl = el('dl'), ul = el('div', { role: 'listbox' });
  host.append(name, dl, ul);
  let sel = 'i0', items = rows;
  const drawInfo = list(dl, (r) => r[0], (r) => el('div', {}, el('dt', { textContent: r[0] }), el('dd')), (n, r) => set(n.lastChild, { textContent: r[1] }));
  const drawRows = list(ul, (r) => r.id, (r) => el('button', { className: 'orow', id: r.id }), (n, r) => set(n, { textContent: r.name, 'aria-pressed': String(r.id === sel) }));
  const draw = () => { drawInfo(info(sel)); drawRows(items); };
  draw();
  return { select(id) { sel = id; draw(); }, remove(id) { items = items.filter((r) => r.id !== id); draw(); }, name };
}
