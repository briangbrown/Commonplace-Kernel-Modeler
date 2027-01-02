// What an edit answers, in plain data (D000, D003, D004).

/** What went wrong, for the user and for a problem report. `code` is a row of the message catalog (D009). */
export interface Refusal {
    code: string;
    kind: 'input' | 'stale' | 'geometry' | 'unavailable' | 'fault';
    /** In meters and radians, never formatted. */
    data: Record<string, unknown>;
    /** The kernel's own words, for a report. Until D009 words a code, they are also what the user reads. */
    kernel?: { verb: string; code: string; message: string; cause?: string };
}
export interface Notice {
    code: string;
    level: 'info' | 'warning' | 'error';
    data: Record<string, unknown>;
    /** As in a refusal. */
    kernel?: { verb: string; code: string; message: string };
}
export type Result<T> = { ok: true; value: T; notices: Notice[] } | { ok: false; error: Refusal; notices: Notice[] };
