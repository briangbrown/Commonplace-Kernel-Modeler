// Gives the browser tests that failed to the issue about the nightly run (D005). Only .github/workflows/nightly.yml adds this reporter.
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { tell } from '../../build/nightly-issue.mjs';

export default class Nightly {
    onBegin(_config, suite) {
        this.suite = suite;
    }
    onEnd() {
        const failed = this.suite.allTests().filter((t) => t.outcome() === 'unexpected');
        tell(
            failed
                .map((t) => {
                    const [error] = t.results.flatMap((r) => r.errors);
                    const why = stripVTControlCharacters(error?.message ?? 'it was expected to fail').split('\n')[0];
                    return `${path.basename(t.location.file)}: "${t.title}"\n    ${why}`;
                })
                .join('\n'),
        );
    }
}
