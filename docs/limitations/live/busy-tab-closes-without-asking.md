# A busy tab can close without asking in Safari and Firefox

| | |
| --- | --- |
| What you see | You close a tab with work that is saved nowhere, and it closes at once. The browser does not ask whether you want to leave. |
| Cause | Plumbline. The browser asks it whether work would be lost, and it cannot answer while it computes. WebKit, the engine of Safari, waits about 50 milliseconds for the answer. Firefox waits longer: it asked when Plumbline was busy for half a second, and did not when it was busy for two. Chromium, the engine of Chrome and Edge, asked both times. Nobody has tried it in Safari itself. |
| What to do instead | Save a file before you close a tab that says it is not saved. |
| Test | [`tests/scenarios/notices.spec.mjs`](../../../tests/scenarios/notices.spec.mjs), "closing a tab with work that is saved nowhere asks, unless the page is busy for longer than Firefox or WebKit waits" |
| Ended by | Nothing is planned. |
