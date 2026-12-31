// The codes each verb the application commits with may refuse with must be the stored ones.
// A code that comes or goes in an upgrade fails here by name. Look at what Plumbline does with it, then update the list.
import { equal } from './check.mjs';
import { refusalCodes } from './stored-codes.mjs';
import { UPDATE } from './upgrade.mjs';

export const codes = Object.entries(refusalCodes).map(([verb, stored]) => ({
    name: `refusal codes of ${verb}`,
    run({ K }) {
        const current = K.refusalCodes(verb);
        equal(
            { added: current.filter((c) => !stored.includes(c)), removed: stored.filter((c) => !current.includes(c)) },
            { added: [], removed: [] },
            `changes in the refusal codes of ${verb}, to look at and then store with \`${UPDATE}\``,
        );
    },
}));
