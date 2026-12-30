// the rules of the definitions for scripts outside the browser, see docs/usage.md ("Extensions")
import type { Definition, MarkType } from './index.js';

/** The definition merged with its parents, `load(url)` reads a file, by default with fetch; it rejects of a part which is none of gen-vis 6 or 5 (the keys of 4.x, e.g. `mapping`, or a `$schema` of another version); a part of 5 is read as one of 6. */
export declare function resolveParents(def: Definition, url: string, load?: (url: string) => string | Promise<string>): Promise<Definition>;
/** The warnings of common mistakes of a merged definition: the schema, the semantic checks, also of every value of its controls, and of its `rows` if given, e.g. a dim of dates whose values are no dates; the paths are the ones of the definition, e.g. `dims.y.scale`, `marks[1].fill`. A definition which is none of gen-vis 6 or 5 (the keys of 4.x or a `$schema` of another version) has that one message and is not checked; one of 5 has a message of its `$schema` and of each name of 5 and is checked as one of 6, a name of 5 in one of 6 (e.g. `orient` of a mark) is answered with its name of 6. The texts are `<path>: <message>`; `findings` (not enumerable) has them as objects with their severity: `error` of what the draw refuses (the same words and `id` as its message, e.g. `markType`), else `warning`. */
export declare function validateDef(def: Definition, rows?: Record<string, unknown>[] | null, options?: { geometry?: MapGeometry | null }): string[] & { readonly findings: CheckFinding[], readonly notes: string[] };
/** The geometry of the map of a definition, see loadGeometry. */
export interface MapGeometry { of(geo: Record<string, unknown>): unknown }
/** The geometry of the map of a (merged) definition for `validateDef(def, rows, { geometry })`, which compares its keys with the rows: no value with a feature is a warning, some without one a note (`notes`). `load(url)` resolves to the text of `geo.data` as it is written; null of a definition without a map. */
export declare function loadGeometry(def: Definition, load: (url: string) => string | Promise<string>): Promise<MapGeometry | null>;
/** A finding of validateDef: `path` null of a message without one. */
export interface CheckFinding { severity: 'error' | 'warning'; id?: string; path: string | null; message: string }
/** The definition with the expressions of its globals evaluated, `names` are the globals and the fields of the selected entries (`year:name`, `globals.year`), by default the ones of the defaults of its globals and controls (what `variants(def)[0]` of 5 gave); the other expressions stay. */
export declare function resolve(def: Definition, names?: Record<string, unknown>): Definition;
export declare function registerMarkType(name: string, type: MarkType): void;
/** A mark type by its name, also as written in a definition of the coordinate system `coord` ("cartesian" by default), e.g. "bar" or "cell": its full name, its coordinate system ("svg" of the elements of every one, "annotation"), its kind and whether its marks are areas filled with the color of their category (bars, areas, arcs, regions, rects), e.g. for the colors of a house style; undefined of an unknown type. */
export declare function markType(name: string, coord?: string): { name: string, coord: string | undefined, kind: string, filled: boolean } | undefined;
/** A coordinate system of the page, experimental, see registerCoord of the package. */
export declare function registerCoord(name: string, coord: Record<string, unknown>): void;
/** A scheme of its own, e.g. the colors of a house style, for `scheme` of the categories and the scales as the ones of d3, `colors` are CSS colors; returns a function which restores the scheme registered before under that name. */
export declare function registerScheme(name: string, colors: string[] | (string[] | null | undefined)[]): () => void;
/** The decompressors of parquet files other than snappy, see `registerCompressors` of the package. */
export declare function registerCompressors(compressors: Record<string, (input: Uint8Array, outputLength: number) => Uint8Array>): void;
/** The rows of data as the load reads them: CSV, TSV, JSON (a list of rows) or parquet (bytes), by `format` or by the content. */
export declare function parseData(data: string | ArrayBuffer | ArrayBufferView | Record<string, unknown>[], format?: 'csv' | 'tsv' | 'json' | 'parquet', columns?: string[] | null): Promise<Record<string, unknown>[]>;
/** The format of the data of a url: `format` or the one of its extension, undefined of neither. */
export declare function dataFormat(url: string, format?: string): 'csv' | 'tsv' | 'json' | 'parquet' | undefined;
/** Loads the transforms, so validateDef infers the types of their columns. */
export declare function loadTransforms(): Promise<unknown>;
/** A change or a note of `migrateDef`: the path of the definition of 5, e.g. `marks[0].orient`, and what changed or what to check. */
export interface MigrationMessage { path: string, message: string }
/** The definition of gen-vis 5 `def` as one of 6 (a new object, see docs/migration-6.md), the rules of `gen-vis migrate`: `changes` the names and forms which changed, `notes` what it does not decide, e.g. a `scale.order` beside an `order` of the dim. `kind` "defaults": the defaults of a house style (see registerDefaults). `unambiguous`: only the names and forms which 6 reads as nothing else (not the ends `x1`, `y1` of rules, not the `$schema`), so a definition of 6 stays as it is; so is one whose `$schema` is the one of 6. The legends of 6 by default need the chain of a chart, see chainLegends. */
export declare function migrateDef(def: Record<string, unknown>, options?: { kind?: 'definition' | 'defaults', unambiguous?: boolean }): { def: Definition, changes: MigrationMessage[], notes: MigrationMessage[] };
/** The legends a chart of 5 had not and 6 draws by default (a dim written in `dims` whose categories or scale color a mark): of the definitions of its chain as the ones of 6 (of migrateDef), root-most first, the dims and the indexes of the definitions which declare them; `"legend": false` in one of them keeps the chart of 5. */
export declare function chainLegends(parts: Record<string, unknown>[]): { dim: string, parts: number[] }[];
/** Whether a chart of 5 is drawn in the locale of 5 by default, `de` (6: `en`): its chain (the definitions as the ones of 6, of migrateDef, root-most first) sets no `locale` and no `language`; `"locale": "de"` in one of them keeps the chart of 5. */
export declare function chainLocale(parts: Record<string, unknown>[]): boolean;
/** The dims of a chart of 5 whose listed `categories` were all of them (5: without `fromData`; 6: the other values of the data follow them): of the definitions of its chain as the ones of 6 (of migrateDef), root-most first, the dims and the indexes of the definitions which list categories of the dim; `"fromData": false` in one of them keeps the chart of 5. */
export declare function chainCategories(parts: Record<string, unknown>[]): { dim: string, parts: number[] }[];
/** The titles of the rows of a chart of 5 (of panels in one column, of facets with `rows` only), which 5 wrote right of them and 6 writes above them by default: of the definitions of its chain as the ones of 6 (of migrateDef), root-most first, the indexes of the ones with panels or facets, [] if nothing changes; `"facets": { "rowHeaders": "right" }` in one of them (see rowHeadersRight) keeps the chart of 5. */
export declare function chainRowHeaders(parts: Record<string, unknown>[]): number[];
/** The definition `def` with `"facets": { "rowHeaders": "right" }`, a new object. */
export declare function rowHeadersRight(def: Record<string, unknown>): Record<string, unknown>;
