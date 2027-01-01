// The schema library, with code generation off: the content security policy of the site forbids evaluated code.
// The setting is read when a schema is made, so this module comes before every package that makes one.
import { z } from 'zod';

z.config({ jitless: true });
export { z };
