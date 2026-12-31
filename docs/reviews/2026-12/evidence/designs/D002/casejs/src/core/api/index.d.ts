import type { Quad, Result } from '../../base/result.ts';
export type Host = {
    clock(): number;
    ids: {
        next(): string;
    };
    writer: string;
};
export type Command = {
    type: 'rectangle';
    corners: Quad;
};
export type Core = {
    run(command: Command): Promise<Result<{
        faces: string[];
    }>>;
    query(name: 'faceCount'): Promise<Result<number>>;
    subscribe(listener: (record: {
        changed: string[];
    }) => void): () => void;
};
export declare function createCore(host: Host): Promise<Core>;
