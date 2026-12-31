// The browser tests: every *.spec.mjs in tests/scenarios. docs/architecture/testing.md explains them.
import { defineConfig } from '@playwright/test';
import path from 'node:path';

export default defineConfig({
    testDir: 'tests/scenarios',
    outputDir: 'test-results',
    fullyParallel: true,
    workers: 4,
    timeout: 60_000,
    // A retry hides a race, and a forgotten `.only` hides every other test (D005).
    retries: 0,
    forbidOnly: true,
    reporter: [['list'], ['./tests/scenarios/selection.mjs']],
    use: {
        // The folder that is served. The seeded defects are tested in a copy of it.
        root: path.resolve(import.meta.dirname, process.env.PLUMBLINE_ROOT || '.'),
        launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'full', use: { browserName: 'chromium', viewport: { width: 1360, height: 860 } } },
        { name: 'small', grep: /@core/, use: { browserName: 'chromium', viewport: { width: 1024, height: 700 } } },
    ],
});
