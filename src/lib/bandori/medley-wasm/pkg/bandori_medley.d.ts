/* tslint:disable */
/* eslint-disable */

/**
 * Run one normalized medley search. The caller owns stop timing, progress
 * throttling, and the instant at which search (before hydration) finishes.
 */
export function runMedleySearchJson(input_json: string, memory_budget_bytes: number, stop_reason_callback: Function, incumbent_json_callback: Function, search_finished_callback: Function): string;

/**
 * Plan exact cumulative event Pt using the single-song scorer in the calling Worker.
 */
export function runScoreControlJson(input_json: string, stop_reason_callback: Function): string;

/**
 * One-team entry using the same resource-control and hydration boundary.
 */
export function runSingleSearchJson(input_json: string, memory_budget_bytes: number, stop_reason_callback: Function, incumbent_json_callback: Function, search_finished_callback: Function): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly runMedleySearchJson: (a: number, b: number, c: number, d: any, e: any, f: any) => [number, number, number, number];
    readonly runScoreControlJson: (a: number, b: number, c: any) => [number, number, number, number];
    readonly runSingleSearchJson: (a: number, b: number, c: number, d: any, e: any, f: any) => [number, number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
