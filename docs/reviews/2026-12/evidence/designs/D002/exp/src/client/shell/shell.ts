import type { Core } from '../../core/api/index.ts'
export function createShell(core: Core, button: HTMLElement): void {
  button.addEventListener('click', async () => {
    const r = await core.run({ type: 'rectangle', corners: [[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]] })
    if (r.ok) { const { exportStep } = await import('./export.ts'); console.log(exportStep()) }
  })
}
