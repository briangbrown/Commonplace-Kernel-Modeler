// Plays recorded input (D005): the pointer, wheel and key events of tests/recordings/, in their order and at their times.
// docs/architecture/testing.md describes the format.
//
// Nothing waits for the times to pass. The player stops the clock of the page (its timers, `performance.now()` and its
// frames) and moves it on by the recorded time before each event. So two presses 400 ms apart are 400 ms apart to the
// application on any machine, however slow, and a replay takes no longer than its events.
import fs from 'node:fs';
import path from 'node:path';

/** @typedef {{ time: number, kind: 'down' | 'move' | 'up' | 'lost' | 'wheel' | 'key down' | 'key up',
 *     device?: 'mouse' | 'touch', id?: number, button?: 'left' | 'middle' | 'right', x?: number, y?: number,
 *     dx?: number, dy?: number, key?: string }} Recorded */
/** @typedef {{ about: string, made: string, view: [number, number], events: Recorded[] }} Recording */

/** @returns {Recording} */
export const recording = (name) =>
    JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../recordings', `${name}.json`), 'utf8'));

/**
 * Touch events as a screen sends them: Chromium only. Each finger is `[x, y, id]`, and without an id its place in the
 * list counts. A `touchEnd` names the fingers that lift, or none when all do.
 */
export async function touching(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, points) =>
        cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: points.map(([x, y, id], i) => ({ x, y, id: id ?? i })),
        });
}

/** Opens the application on a clock that `replay` can stop. Until then it runs as always. */
export async function openForReplay(app, query) {
    await app.page.clock.install();
    await app.open(query);
}

/** Plays a recording on a page that `openForReplay` opened, and waits until its last edit is drawn. */
export async function replay(app, name) {
    const { page } = app,
        { view, events } = recording(name),
        box = await page.locator('#view').boundingBox(),
        scale = box.height / view[1], // the height alone sets the size of the model in the view
        send = await player(page, (e) => [box.x + box.width / 2 + e.x * scale, box.y + box.height / 2 + e.y * scale]);
    // a minute after what went before, so that no click before the recording joins one in it
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
    let now = 0;
    for (const e of events) {
        if (e.time > now) await page.clock.runFor(e.time - now);
        now = e.time;
        await send(e);
    }
    await page.clock.resume();
    await app.drawn();
}

/** Sends one event to the page. `at` answers where it is on the page. */
async function player(page, at) {
    const touch = await touching(page),
        fingers = new Map(); // those on the glass: the protocol wants all of them with each that lands or moves
    const place = (e) => [...fingers.set(e.id, [...at(e), e.id]).values()];
    const finger = {
        down: (e) => touch('touchStart', place(e)),
        move: (e) => touch('touchMove', place(e)),
        up(e) {
            const lifted = fingers.get(e.id);
            fingers.delete(e.id);
            return touch('touchEnd', [lifted]);
        },
        lost() {
            fingers.clear();
            return touch('touchCancel', []);
        },
    };
    const mouse = {
        down: (e) => page.mouse.down({ button: e.button }),
        move: (e) => page.mouse.move(...at(e)),
        up: (e) => page.mouse.up({ button: e.button }),
    };
    const other = {
        async wheel(e) {
            await page.mouse.move(...at(e));
            await page.mouse.wheel(e.dx ?? 0, e.dy ?? 0);
        },
        // a second `key down` without a `key up` between them arrives as a repeat, as from a key that is held
        'key down': (e) => page.keyboard.down(e.key),
        'key up': (e) => page.keyboard.up(e.key),
    };
    return (e) => ({ touch: finger, mouse })[e.device ?? 'mouse'][e.kind]?.(e) ?? other[e.kind](e);
}
