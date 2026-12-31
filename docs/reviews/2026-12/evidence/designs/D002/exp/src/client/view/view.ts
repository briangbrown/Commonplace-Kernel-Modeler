/// <reference path="../../../types/three.d.ts" />
import { Scene, REVISION } from 'three'
import type { Core } from '../../core/api/index.ts'

export function createView(core: Core, el: HTMLElement): { scene: Scene } {
  const scene = new Scene()
  core.subscribe((record) => { el.textContent = `changed: ${record.changed.join(', ')} (three r${REVISION})` })
  return { scene }
}
