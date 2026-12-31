import { html, render } from 'lit-html';
import { repeat } from 'lit-html/directives/repeat.js';
import { rows, info } from './model.js';
export function mount(host) {
  let sel = 'i0', items = rows;
  const draw = () => render(html`<input value="Roof" aria-label="Name"><dl>${info(sel).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <div role="listbox">${repeat(items, (r) => r.id, (r) => html`<button class="orow" id=${r.id} aria-pressed=${String(r.id === sel)}>${r.name}</button>`)}</div>`, host);
  draw();
  return { select(id) { sel = id; draw(); }, remove(id) { items = items.filter((r) => r.id !== id); draw(); } };
}
