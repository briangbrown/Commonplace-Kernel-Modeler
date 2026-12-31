// Fails a run when one of the files named on the command line matches no test (D005).
// The runner itself fails only when all of them match none.
export default class Selection {
    onBegin(_config, suite) {
        const args = process.argv.slice(process.argv.indexOf('test') + 1),
            files = suite.allTests().map((t) => t.location.file);
        // the word after a flag may be the flag's value, so it is not looked up
        const named = args.filter((a, i) => !a.startsWith('-') && !/^-[^=]*$/.test(args[i - 1] ?? ''));
        this.missing = named.filter((n) => !files.some((f) => new RegExp(n.replace(/(:\d+)+$/, ''), 'i').test(f)));
    }
    onEnd() {
        if (!this.missing.length) return undefined;
        console.log(`\nNo test was found for: ${this.missing.join(', ')}`);
        return { status: 'failed' };
    }
}
