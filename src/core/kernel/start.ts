// The kernel of this process: started once, under one writer, and shared by the geometry of every document (D003).
import { createGeometry } from './geometry.ts';
import { createModels, type KernelModule } from './models.ts';

/** The kernel's form of a writer. A host gives one of 12 characters (D010). */
const WRITER = /^[a-y][a-z0-9]{0,23}$/;

/** What made the geometry, for a saved document and a problem report. */
export interface Stamps {
    /** The release of the kernel's package. No export names it, so whoever makes the adapter has to say it. */
    kernel: string;
    meshFormat: string;
    /** What begins every new id, or null before the start. */
    writer: string | null;
}

export function createKernel({ kernel: K, release }: { kernel: KernelModule; release: string }) {
    const used = new Set<string>(),
        make = createModels({ kernel: K });
    let writer: string | null = null;
    return {
        /** Loads the parts of the kernel. A writer that was used before is refused: the kernel would give its ids a second time. */
        async start(named: string): Promise<void> {
            if (!WRITER.test(named)) throw new RangeError('The kernel takes no writer of this form.');
            if (used.has(named)) throw new RangeError('This writer was used before.');
            used.add(named);
            await K.loadKernel({ writer: named });
            writer = named;
        },
        stamps: (): Stamps => ({ kernel: release, meshFormat: K.MESH_FORMAT_VERSION, writer }),
        /** Reads the kernel's saved form into a model that can become a definition. Until D003-9. */
        loadModel: make.loadModel,
        /** The geometry of one more document. */
        geometry: () => createGeometry({ kernel: K, make }),
    };
}
