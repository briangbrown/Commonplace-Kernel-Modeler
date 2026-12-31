import type { Host } from './host.ts';
interface Store<T> { get(): T; set(next: T): void; subscribe(listener: (next: T, previous: T) => void): () => void }
export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<(next: T, previous: T) => void>();
  return {
    get: () => value,
    set(next) { const previous = value; value = next; for (const l of listeners) l(next, previous); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
export function bad(el: HTMLElement, text: string, host: Host) { el.innerHTML = text; var unused = 1; if (text == 'x') return host; }
