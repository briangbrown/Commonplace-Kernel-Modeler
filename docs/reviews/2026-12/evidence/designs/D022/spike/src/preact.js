import { h, render } from 'preact';
import { rows, info } from './model.js';
export function mount(host) {
  let sel = 'i0', items = rows;
  const App = () => [h('input', { defaultValue: 'Roof', 'aria-label': 'Name' }), h('dl', null, info(sel).map(([k, v]) => h('div', { key: k }, h('dt', null, k), h('dd', null, v)))),
    h('div', { role: 'listbox' }, items.map((r) => h('button', { key: r.id, class: 'orow', id: r.id, 'aria-pressed': String(r.id === sel) }, r.name)))];
  const draw = () => render(h(App), host);
  draw();
  return { select(id) { sel = id; draw(); }, remove(id) { items = items.filter((r) => r.id !== id); draw(); } };
}
