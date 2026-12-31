// The worker: the only place that may contact the local address. It keeps one streaming answer open and posts replies.
const text = new TextDecoder();
const post = (url, body) => fetch(url, { method: 'POST', body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: (await r.text()).slice(0, 200) }), (e) => 'refused: ' + e.message);
self.onmessage = async (e) => {
  const { id, what } = e.data;
  if (what.post) return postMessage({ id, value: await post(what.post, what.body ?? {}) });
  if (what.listen) {
    let r; try { r = await fetch(what.listen, { method: 'POST', body: JSON.stringify(what.body) }); } catch (err) { return postMessage({ id, value: 'refused: ' + err.message }); }
    if (!r.ok) return postMessage({ id, value: 'status ' + r.status });
    postMessage({ id, value: 'open' });
    let rest = ''; const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; rest += text.decode(value, { stream: true }); let cut; while ((cut = rest.indexOf('\n')) >= 0) { const message = JSON.parse(rest.slice(0, cut)); rest = rest.slice(cut + 1); fetch(what.answer, { method: 'POST', body: JSON.stringify({ id: message.id, value: 'x'.repeat(message.size) }) }); } }
    postMessage({ id: 'event', value: 'closed' });
  }
};
