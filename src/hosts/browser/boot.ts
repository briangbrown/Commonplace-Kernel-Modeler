// The first script of the page: it starts the application, and when that fails it says so (D006, D009).
// It uses no other file, so it still runs when one is missing or does not fit the others.
document.querySelector('#no-script')?.remove(); // a script runs

/** What the page says for each way in which the start can fail. app.js names some of them in the `code` of its error. */
const REASONS = {
    'start.load-failed': 'A part of it did not load, or its parts do not fit together.',
    'start.unsupported':
        'It draws with WebGL 2, which this browser does not offer now. Turn on graphics or hardware acceleration in the settings of the browser and restart it, or open this page in a current Chrome, Edge, Firefox or Safari on a desktop computer.',
    'start.kernel-failed': 'The geometry kernel, which makes every shape, did not load.',
    'start.failed': 'Something went wrong while it started.',
};
type Code = keyof typeof REASONS;
/** An error of app.js. Anything can be caught, so the code below reads `code` and `message` as if they might be missing. */
type Failure = { code: Code; message: string };
// Without the styles the page is useless, so it shows the message alone. WebKit, which Safari is built on, can run this
// before the styles are there. Once the page is loaded, they are there or have failed.
const styled = () => getComputedStyle(document.documentElement).getPropertyValue('--bg') !== '';
boot();

async function boot() {
    let failed: Code = 'start.load-failed';
    try {
        if (!styled() && document.readyState !== 'complete')
            await new Promise((done) => addEventListener('load', done, { once: true }));
        if (!styled()) throw new Error('app.css did not load');
        const { start } = await import('../../app.js');
        const ready = start(); // one that is not there does not fit this page
        failed = 'start.failed';
        await ready;
    } catch (error) {
        explain(error, REASONS[(error as Failure)?.code] ? (error as Failure).code : failed);
    }
}

/** Says that the application did not start, why, and what to do. */
function explain(error: unknown, code: Code) {
    console.error(error);
    const make = (tag: string, text = '') => Object.assign(document.createElement(tag), { textContent: text });
    const screen = make('div'),
        reload = make('button', 'Reload'),
        details = make('p');
    reload.addEventListener('click', () => location.reload());
    details.id = 'start-details';
    details.append(
        'For a problem report: ',
        make(
            'code',
            `${code}. ${(document.querySelector('#build') as Element).textContent}. ${(error as Failure)?.message ?? error}`,
        ),
    );
    screen.setAttribute('role', 'alert');
    screen.append(
        make('h2', 'Plumbline could not start'),
        make('p', `${REASONS[code]} The model kept in this browser is unchanged.`),
        reload,
        details,
    );
    // the other buttons have nothing to work on
    for (const e of document.querySelectorAll('button, select, input')) e.toggleAttribute('disabled', true);
    (document.querySelector(styled() ? '#loading' : 'body') as Element).replaceChildren(screen);
    reload.focus();
}
