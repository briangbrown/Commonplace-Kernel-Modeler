// The browser worker of the trial. The browser tells the worker, and not the page, what the security policy refused here.
// So the worker listens before it asks for the kernel, and sends each refusal to the page.
self.addEventListener('securitypolicyviolation', (e) => self.postMessage({ type: 'refused', what: `in the worker, ${e.violatedDirective}: ${e.blockedURI}` }));
const waiting = [];
self.onmessage = (e) => waiting.push(e.data);
const { core } = await import('./core.js');
const answer = await core((message) => self.postMessage(message));
for (const data of waiting) answer(data);
self.onmessage = (e) => answer(e.data);
