// The browser tests: every *.spec.mjs in tests/scenarios. docs/architecture/testing.md explains them.
import { defineConfig } from '@playwright/test';
import path from 'node:path';

export default defineConfig({
    testDir: 'tests/scenarios',
    outputDir: 'test-results',
    // Reference pictures come from CI, never from a run: `none` keeps this one from writing a missing picture there.
    snapshotPathTemplate: 'tests/pictures/{arg}{ext}',
    updateSnapshots: 'none',
    globalSetup: path.join(import.meta.dirname, 'tests/scenarios/setup.mjs'),
    fullyParallel: true,
    workers: 4,
    // GitHub's machines differ in speed by a factor of two, and the longest tests take 35 to 65 s there.
    timeout: process.env.CI ? 120_000 : 60_000,
    // What an expectation waits for, as long as a click does (`actionTimeout`). Five seconds are too short on a slow machine.
    expect: { timeout: 20_000 },
    // A retry hides a race, and a forgotten `.only` hides every other test (D005).
    retries: 0,
    forbidOnly: true,
    // In CI, `github` also shows the message of a failed test beside the pull request.
    reporter: [
        ['list'],
        ['./tests/scenarios/selection.mjs'],
        .../** @type {import('@playwright/test').ReporterDescription[]} */ (process.env.CI ? [['github']] : []),
    ],
    use: {
        // The folder that is served: the site as it is deployed, or a copy of the sources with a seeded defect.
        root: path.resolve(import.meta.dirname, process.env.PLUMBLINE_ROOT || 'dist'),
        launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
        // What a click or a wait needs is there within seconds, or never. Without this it would hang until the test's own time is over.
        actionTimeout: 20_000,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'full', use: { browserName: 'chromium', viewport: { width: 1360, height: 860 } } },
        { name: 'small', grep: /@core/, use: { browserName: 'chromium', viewport: { width: 1024, height: 700 } } },
    ],
});
