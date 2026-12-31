import { createCore } from '../../core/api/index.ts'
import { createView } from '../../client/view/index.ts'
import { createShell } from '../../client/shell/index.ts'

const core = await createCore({ clock: () => Date.now(), ids: { next: () => crypto.randomUUID() }, writer: 'a' + crypto.randomUUID().replace(/-/g, '').slice(0, 12) })
createView(core, document.querySelector('#view')!)
createShell(core, document.querySelector('#go')!)
