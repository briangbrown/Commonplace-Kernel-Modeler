// The browser tests in Firefox and WebKit (D005). docs/architecture/testing.md explains them.
import { defineConfig } from '@playwright/test';
import chromium from './playwright.config.mjs';

const viewport = { width: 1360, height: 860 };
/** @type {import('@playwright/test').PlaywrightTestConfig['projects']} */
const ENGINES = [
    {
        name: 'firefox',
        use: {
            browserName: 'firefox',
            viewport,
            // without a window it has no WebGL 2 on a computer without a graphics card
            headless: false,
            launchOptions: {
                firefoxUserPrefs: {
                    // in a window it asks for /favicon.ico, which the page has not and the security policy refuses
                    'browser.chrome.site_icons': false,
                    // the page behind another one goes on drawing, as in the other engines
                    'layout.testing.top-level-always-active': true,
                },
            },
        },
    },
    { name: 'webkit', use: { browserName: 'webkit', viewport, launchOptions: {} } },
];
export default defineConfig({
    ...chromium,
    projects: ENGINES.flatMap((engine) => [engine, { ...engine, name: `${engine.name}-core`, grep: /@core/ }]),
});
