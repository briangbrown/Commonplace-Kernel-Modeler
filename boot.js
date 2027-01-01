// The first script of the page: it loads the application, and when that fails it says so (D006).
// It uses no other file, so it still runs when one is missing or does not fit the others.
// The styles are loaded before any script runs. Without them the page is useless, so it shows the message alone.
const styled = getComputedStyle(document.documentElement).getPropertyValue('--bg') !== '';
if (styled) import('./app.js').catch(explain);
else explain(new Error('app.css did not load'));

/** Says that the application did not start, why, and what to do. */
function explain(error) {
    console.error(error);
    const make = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
    const screen = make('div'),
        reload = make('button', 'Reload'),
        details = make('p');
    reload.addEventListener('click', () => location.reload());
    details.id = 'start-details';
    details.append(
        'For a problem report: ',
        make('code', `start.load-failed. ${document.querySelector('#build').textContent}. ${error?.message ?? error}`),
    );
    screen.setAttribute('role', 'alert');
    screen.append(
        make('h2', 'Plumbline could not start'),
        make(
            'p',
            'A part of it did not load, or its parts do not fit together. The model kept in this browser is unchanged.',
        ),
        reload,
        details,
    );
    document.querySelector(styled ? '#loading' : 'body').replaceChildren(screen);
    reload.focus();
}
