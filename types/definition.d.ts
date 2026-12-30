// the types of the definitions, generated of src/schema/definition.js by `npm run types`, see scripts/types.js

/**
 * The rows of the chart: an expression of the values of the rows (`@dim`) and the globals, e.g. "@year == @globals.year and @value > 0", or the values of dims, e.g. { "year": "@globals.year" }, null removes the one of a parent.
 */
export type Filter = boolean | string | Conditions | None;
/**
 * A value, a reference "@name" or an expression in its string syntax ("=...").
 */
export type Value = string | number | boolean | null;
/**
 * Removes the part of a parent.
 */
export type None = null;
/**
 * The space around the plot area of a facet in pixels, of the axes and their titles, measured by default: leave it out (a fixed side cuts a longer text, gen-vis check notes it), set a side only to align charts, e.g. { "left": 60 }; a side without one is the one of the styles of the page (--gen-vis-margin-left: 60px, also of rem, em or pt, or auto) or of its defaults (registerDefaults, e.g. of a house style), else measured ("auto") of the labels of the axes, their tick marks and their titles; an expression of totalWidth, e.g. steps of it, also of "auto" (an expression without a value is no side).
 */
export type Margins =
    | {
          /**
           * The margin at the top in pixels, or "auto".
           */
          top?: NumberValue | 'auto';
          /**
           * The margin at the right in pixels, or "auto".
           */
          right?: NumberValue | 'auto';
          /**
           * The margin at the bottom in pixels, or "auto".
           */
          bottom?: NumberValue | 'auto';
          /**
           * The margin at the left in pixels, or "auto".
           */
          left?: NumberValue | 'auto';
      }
    | 'auto';
/**
 * A number, a reference "@name", e.g. to a global, or an expression, e.g. of totalWidth.
 */
export type NumberValue = number | `=${string}` | `@${string}`;
/**
 * Number and date formats and the texts of the buttons and screen readers, the name of a built-in locale, a language of Intl (e.g. fr or de-CH) or a d3 locale definition merged into one; without one the one of `language` (if it is one), else en.
 */
export type Locale =
    | ('de' | 'en')
    | string
    | {
          /**
           * de, en or a language of Intl.
           */
          base?: string;
          /**
           * The titles of the buttons, the texts of screen readers and the name of the total of the hover.
           */
          texts?: {
              /**
               * The button of the PNG.
               */
              download?: string;
              /**
               * The button of the copy of the PNG.
               */
              copy?: string;
              /**
               * The title of the copy after a copy.
               */
              copied?: string;
              /**
               * The button of the CSV.
               */
              csv?: string;
              /**
               * The button of the SVG.
               */
              svg?: string;
              /**
               * The button of the table (the prop table), also its name while the table is shown.
               */
              table?: string;
              /**
               * The title of the button of the table while it is shown.
               */
              showChart?: string;
              /**
               * The note below the table of the rows not drawn, {n} is their number, e.g. "… and {n} more rows".
               */
              more?: string;
              /**
               * The kind of a facet with a hover, e.g. chart.
               */
              chart?: string;
              /**
               * The description of the keys of the hover.
               */
              keys?: string;
              /**
               * The button which zooms in, of a map with a zoom.
               */
              zoomIn?: string;
              /**
               * The button which zooms out.
               */
              zoomOut?: string;
              /**
               * The button which shows the whole map again.
               */
              zoomReset?: string;
              /**
               * The name of the row of the sum of the stacked values of the hover (hover.total true), Total of en, Gesamt of de.
               */
              total?: string;
          };
          /**
           * See d3.formatLocale, e.g. decimal, thousands, grouping and currency ([prefix, suffix]).
           */
          number?: {
              [k: string]: unknown;
          };
          /**
           * See d3.timeFormatLocale, e.g. date, months and shortMonths.
           */
          time?: {
              [k: string]: unknown;
          };
          /**
           * The formats of the ticks of time axes without format, by the interval of the date.
           */
          timeTicks?: {
              millisecond?: string;
              second?: string;
              minute?: string;
              hour?: string;
              day?: string;
              week?: string;
              month?: string;
              year?: string;
          };
      };
/**
 * Moves the hover by [x, y] pixels.
 *
 * @minItems 2
 * @maxItems 2
 */
export type Pair = [number | null, number | null];
/**
 * null or false removes the part, e.g. the one of a parent.
 */
export type Removed = null | false;
/**
 * Extends the domain by absolute values, [start, end], the values are added.
 *
 * @minItems 2
 * @maxItems 2
 */
export type Pair1 = [number | null, number | null];
export type PropEntry =
    | Value
    | {
          [k: string]: PropEntry;
      };
/**
 * true is the part of the defaults ({}), null or false removes the part, e.g. the one of a parent.
 */
export type Switch = true | null | false;
/**
 * The symbol before the name of a category: auto (the default) of the marks of the categories (a box of their bars or areas, a line of their lines, a dot of their points), line, rect or circle in its color with the style of the first mark of its kind of the categories (e.g. the dash and the width of the lines), or the svg elements, drawn in a box of width x height pixels (size both, by default the one of the defaults of the chart, 16) from 0, 0, at the middle of the capitals of the name; null (or an object without elements) is none, e.g. instead of the one of a parent.
 */
export type LegendSymbol =
    | null
    | (`=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto'))
    | {
          /**
           * The shape of the symbol, auto the one of the marks of the category.
           */
          type: `=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto');
          /**
           * The width and the height of the box in pixels.
           */
          size?: number;
          /**
           * The width of the box, size by default, e.g. a longer line of a dash.
           */
          width?: number;
          /**
           * The height of the box, size by default.
           */
          height?: number;
          props?: Props;
          elements?: Elements;
      }
    | SymbolElements;
/**
 * Left out, the type replaces them, e.g. the ones of a parent.
 */
export type Elements = {
    /**
     * An svg element, e.g. line or circle.
     */
    type: string;
    props?: Props;
}[];
/**
 * A value of a dim, e.g. a date of a string, a reference "@name", e.g. to a global, or an expression, null is taken from the data.
 */
export type DomainValue = number | string | null;
/**
 * A key of a feature of a map or of a category, compared as a string.
 */
export type Key = string | number;

/**
 * A chart of gen-vis 6, see https://github.com/petres/gen-vis: its data, the dims of its columns, the marks drawn of them, the controls of its globals and its texts and sizes. A definition can be a part which is merged into its parent, so no entry is required.
 */
export interface GenVisDefinition {
    /**
     * The version of the definition language, the schema of gen-vis 6 (https://unpkg.com/@preschen/gen-vis@6/schema.json, also of jsdelivr, a full version, e.g. @6.0.0, or node_modules/@preschen/gen-vis/schema.json of the installed package), a definition file needs it, in itself or in a parent; a file of gen-vis 5 (its $schema) is read as one of 6 (gen-vis migrate rewrites it), a definition of gen-vis 4 is not read.
     */
    $schema?: string;
    /**
     * Url of the definition this one is deep merged into, relative to this definition, or a list of them (mixins) merged in their order, later ones override earlier ones. Lists are replaced, lists of entries with ids (marks, controls and their entries) are merged by them. A match of a global (of globals or of a control) without a default is a switch over the value of the other parts.
     */
    parent?: string | string[];
    /**
     * Url of the data, relative to the definition, CSV, TSV, JSON or parquet, by the extension or dataFormat; or the rows themselves, a list of objects, e.g. of a small table.
     */
    data?:
        | {
              [k: string]: unknown;
          }[]
        | string;
    /**
     * The format of the data (csv, tsv, json, parquet), by default the one of the extension of its url, without one parquet, CSV or JSON by the content; or an object of the format (`type`) and how the numbers of CSV and TSV are written, e.g. {"thousands": "."} of 1.234,5.
     */
    dataFormat?:
        | {
              /**
               * The format, by default the one of the extension of the url.
               */
              type?: 'csv' | 'tsv' | 'json' | 'parquet';
              /**
               * The decimal separator of the numbers of CSV and TSV, e.g. ",", by default the other one of "." and "," than `thousands`, else "," of CSV of semicolons and "." of others.
               */
              decimal?: string;
              /**
               * The separator of thousands of the numbers of CSV and TSV, e.g. "." of 1.234,5 (the decimal is a comma), "," of 1,234.5, "'" or " "; numbers of groups of three digits.
               */
              thousands?: string;
          }
        | ('csv' | 'tsv' | 'json' | 'parquet');
    /**
     * Columns computed of the data, e.g. an index of a base year, in their order, see https://github.com/petres/gen-vis/blob/main/docs/definition.md#transform.
     */
    transform?: Transform[] | Transform;
    filter?: Filter;
    /**
     * Values the controls change, with their defaults, e.g. { "year": "2025" }; the parts of the definition refer to them in expressions ("=match(@year, ...)", "@globals.year" of a global a dim shadows) and in templates ("{year}").
     */
    globals?: {
        [k: string]: unknown;
    };
    /**
     * The controls of the globals, e.g. radio buttons of the scale or a slider over the years.
     */
    controls?: Control[];
    /**
     * The title above the chart, a template of the globals, e.g. "Population {year}".
     */
    title?: string | InLanguages;
    /**
     * The text below the title, e.g. the unit, a template of the globals.
     */
    subtitle?: string | InLanguages;
    /**
     * The source of the data below the chart, HTML, e.g. a link, a template of the globals, their values are text.
     */
    source?: string | InLanguages;
    /**
     * The height of a facet in pixels (of the panels together), 400 by default, e.g. steps of totalWidth.
     */
    height?: number | `=${string}` | `@${string}`;
    /**
     * A fixed width of the chart in pixels, on the page and of its images; without it (usual) the chart fills the width of its element, an image is 800 wide.
     */
    width?: number;
    margins?: Margins;
    /**
     * The coordinate system of the marks, cartesian (a horizontal and a vertical axis) by default, polar (an angle and a radius) or geo (a map).
     */
    coord?: `=${string}` | `@${string}` | ('cartesian' | 'polar' | 'geo') | (string & {});
    locale?: Locale;
    /**
     * The language of the texts in several languages (e.g. { "de": "Bevölkerung", "en": "Population" }), a tag, e.g. en, or a global, e.g. @lang of a control or of the page; the locale of the numbers and dates without `locale`; by default the language of `locale`.
     */
    language?: string;
    /**
     * The elements move to their new values in this many milliseconds (true for 300) after a change of a legend, a control or the state.
     */
    transition?: number | boolean;
    /**
     * The class of the element of the visualisation (vis), a template of the globals, e.g. for the styles of a page.
     */
    class?: string;
    /**
     * A text instead of the marks and the legends, a template and an expression of the globals and totalWidth, e.g. steps of a narrow screen, null or an empty text for the marks.
     */
    message?: string | null | `=${string}` | `@${string}`;
    /**
     * A text instead of the marks if there are no rows, e.g. of a filter, a template of the globals.
     */
    empty?: string | InLanguages;
    /**
     * The hover, false (or null) switches it off.
     */
    hover?: Hover | Removed;
    highlight?: Highlight;
    /**
     * Css font-family, by default the css variable --gen-vis-font-family or Inter (in the package).
     */
    fontFamily?: string;
    /**
     * The dims of the columns of the data by their names, the marks and all other parts of the definition refer to them, a text is the column, null removes a dim, e.g. of a parent.
     */
    dims?: {
        [k: string]: Dim | string | None;
    };
    /**
     * A mark or a list of marks, the layers of the chart, drawn in order; also an expression of a global, e.g. "=match(@kind, {map: literal([...])}, literal([...]))".
     */
    marks?: Mark[] | `=${string}` | `@${string}` | Mark;
    /**
     * Plots of their own marks in a grid (below each other by default), sharing x in a column and y in a row; with facets of a dim (`facets.by`) its categories are the columns, of panels in columns the rows; a panel whose marks use another dim of a position has its own scale and axis of it (its value dim, e.g. the counts of a histogram above a scatter plot), `height` and `width` are the shares of its row and its column, it has its own stacks; the labels of shared axes are at the outer panels, the marks of the top level are drawn in every panel. Cartesian charts and maps (each panel a map of the geometry with its own fit).
     */
    panels?: Panel[];
    facets?: Facets;
    /**
     * The geometry of a map (coord geo), the rows are joined to its features, null removes the one of a parent.
     */
    geo?: Geo | None;
}
/**
 * A column computed of the data, e.g. an index of a base year.
 */
export interface Transform {
    /**
     * year: the year of a date, align: the date in the year `year`, format: the text of a date in a time `format`, e.g. %W the week of the year, index: relative to the mean of the base, mean: the mean of the base (all rows by default) of the group, share: of the sum of the group, rolling: the mean of `size` rows, cumulative: the sum up to the row, calc: the value of the expression `expr` of the row, filter: only the rows whose expression `expr` is true, rank: the rank in the group, random: a random number of the row in `range`, the same of every draw (`seed`), lookup: the `value` of the row of a file of `data` of the `key`, bin: a row per class of `edges` and group of `by` with its `start`, `end` and the number of the values of `column` in it (`as`), after the rows or instead of them (`replace`), fold: wide to long, a row per row and column of `columns` with its name (`key`) and its value (`value`), aggregate: the `op` (sum, mean, median, q1, ...) of the values of the group, a column or a row per group (`rows`), window: the value `offset` rows before or after the row (`op` lag, lead, diff, pct) or the `op` (sum, mean, min, max, median, ...) of a window of `size` rows, regression: the value of the least squares fit of `column` on `x` in the group (`method`), e.g. a trend line.
     */
    type:
        | 'year'
        | 'align'
        | 'format'
        | 'index'
        | 'mean'
        | 'share'
        | 'rolling'
        | 'cumulative'
        | 'calc'
        | 'filter'
        | 'rank'
        | 'random'
        | 'lookup'
        | 'bin'
        | 'fold'
        | 'aggregate'
        | 'window'
        | 'regression';
    /**
     * The column of the values, a template of the globals, of a lookup the one of the keys.
     */
    column?: string;
    /**
     * calc: the expression of the value of the row, filter: the expression of the rows which are kept (every text, also "(@a or @b) and @c"), its names are the columns of the row and the globals, e.g. "@value / @inno * 100", "@value > 0" or "@land in ['AT', 'DE']".
     */
    expr?: string | number | boolean | null;
    /**
     * mean: the least number of values, without as many values the mean is missing, 1 by default.
     */
    min?: number;
    /**
     * rank: the largest value is the first one.
     */
    descending?: boolean;
    /**
     * lookup: the url of a file of rows, relative to the definition, not a template.
     */
    data?: string;
    /**
     * lookup: the format of the file, by default the one of the extension of its url, see dataFormat of the definition.
     */
    dataFormat?:
        | {
              /**
               * The format, by default the one of the extension of the url.
               */
              type?: 'csv' | 'tsv' | 'json' | 'parquet';
              /**
               * The decimal separator of the numbers of CSV and TSV, e.g. ",", by default the other one of "." and "," than `thousands`, else "," of CSV of semicolons and "." of others.
               */
              decimal?: string;
              /**
               * The separator of thousands of the numbers of CSV and TSV, e.g. "." of 1.234,5 (the decimal is a comma), "," of 1,234.5, "'" or " "; numbers of groups of three digits.
               */
              thousands?: string;
          }
        | ('csv' | 'tsv' | 'json' | 'parquet');
    /**
     * fold: the column of the names of the folded columns, key by default; lookup: the column of the keys of the rows of the file; random: the column of the keys of the rows, e.g. an id, a row keeps its number also if the rows of the file are in another order (by default its index in the data).
     */
    key?: string;
    /**
     * fold: the column of the values of the folded columns, value by default; lookup: the column of the values of the rows of the file, a template of the globals, e.g. "name_{lang}".
     */
    value?: string;
    /**
     * The name of the new column, by default the one of `column`, which it replaces; bin: the column of the number of the values of the class, count by default; aggregate with `rows`: the column of the aggregate of the group; aggregate of a list of ops: the list of the names of their columns, by default the names of the ops.
     */
    as?: string | [string, ...string[]];
    /**
     * bin: the edges of the classes, numbers and ranges { "from": 50, "to": 250, "step": 5 }, sorted together, e.g. [{ "from": 50, "to": 250, "step": 5 }, 143]. A class includes its start, the last one also its end, values outside the edges are left out.
     */
    edges?: (
        | number
        | string
        | {
              from: number;
              to: number;
              step: number;
          }
    )[];
    /**
     * bin: the width of the classes without edges, also a template of the globals, e.g. "{step}", from the largest multiple of it not above the least value to the smallest one not below the largest value.
     */
    step?: number | string;
    /**
     * bin: the column of the weights of the rows, the value of a class is the sum of the weights of its values, e.g. of a reporting lag.
     */
    weight?: string;
    /**
     * bin: the value of a class, the count (or the sum of the weights), the share of the sum of the group or the density (the share per unit of column, per `per` units), e.g. densities of categories of different sizes.
     */
    normalize?: 'count' | 'share' | 'density';
    /**
     * bin: the value per this many units of the width of a class, e.g. 5 of the count per 5k of classes of unequal widths, of a density the share per 5 units.
     */
    per?: number;
    /**
     * bin: the column of the start of the class, start by default.
     */
    start?: string;
    /**
     * bin: the column of the end of the class, end by default.
     */
    end?: string;
    /**
     * bin, fold: the rows of the transform replace the rows (by default of a fold); without it they come after them (by default of a bin), e.g. a histogram and a strip plot of the same values, the marks draw the rows with the values they use.
     */
    replace?: boolean;
    /**
     * random: the least and the largest number, [0, 1] by default.
     *
     * @minItems 2
     * @maxItems 2
     */
    range?: [number, number];
    /**
     * random: another seed gives other numbers, 0 by default.
     */
    seed?: number | string;
    /**
     * The groups of the rows of the same values of these columns, e.g. a line per category.
     */
    by?: string | string[];
    /**
     * The column of the order of the rows of rolling, cumulative, window and of the first and last values of aggregate, e.g. the date, the order of the rows by default.
     */
    order?: string;
    /**
     * The rows of the base of an index or of a mean: a column and its value, e.g. { "year": "{base}" }, or a range [from, to], e.g. of dates or years, { "year": [1961, 1990] }.
     */
    base?: {
        [k: string]: unknown;
    };
    /**
     * The value of the base of an index (100 by default).
     */
    scale?: number;
    /**
     * The number of the rows of the window of rolling and of the sums, means, least and largest values of window.
     */
    size?: number;
    /**
     * The window of rolling and window: the rows before the row (end, by default) or around it.
     */
    align?: 'end' | 'center';
    /**
     * fold: the columns to fold, a list of names or a pattern with a single `*`, e.g. "20*", the columns of all rows which match, in their order, templates of the globals.
     */
    columns?: string | string[];
    /**
     * aggregate: the aggregate of the values of the group, sum, mean, min, max, count (the number of values), median, q1 and q3 (the lower and the upper quartile), quantile (of `p`), first or last (in the order of `order`), missing values are left out, a list of ops a column of each (named by `as` or by the op), e.g. ["q1", "median", "q3"] of a box plot; window: lag or lead (the value `offset` rows before or after the row, a number or the value as it is, e.g. a text), diff (the value minus the one before) or pct (the change in percent), or sum, mean, min, max, median, q1, q3, quantile of the window of `size` rows.
     */
    op?:
        | (
              | 'sum'
              | 'mean'
              | 'min'
              | 'max'
              | 'count'
              | 'median'
              | 'q1'
              | 'q3'
              | 'quantile'
              | 'first'
              | 'last'
              | 'lag'
              | 'lead'
              | 'diff'
              | 'pct'
          )
        | [
              'sum' | 'mean' | 'min' | 'max' | 'count' | 'median' | 'q1' | 'q3' | 'quantile' | 'first' | 'last',
              ...('sum' | 'mean' | 'min' | 'max' | 'count' | 'median' | 'q1' | 'q3' | 'quantile' | 'first' | 'last')[]
          ];
    /**
     * aggregate and window of the op quantile: the probability, from 0 to 1, e.g. 0.9 of the 90th percentile; interpolated between the two nearest values (R-7, as median, q1 and q3).
     */
    p?: number;
    /**
     * aggregate: a row per group instead of a column, with the columns `by` and `as`, the rows replace the rows.
     */
    rows?: boolean;
    /**
     * window: the number of rows before (lag, diff, pct) or after (lead) the row, 1 by default.
     */
    offset?: number;
    /**
     * The year of align, 2020 by default.
     */
    year?: number;
    /**
     * format: the time format (d3-time-format) of the dates of `column`, e.g. %W (the week of the year from Monday, 00 to 53), %u (the weekday, 1 is Monday), %m (the month), %q (the quarter), %Y-%m (a month of a year); the names of months and days (%b, %B, %a, %A) are the ones of the locale of the chart (`locale`, `language`).
     */
    format?: string;
    /**
     * regression: the column of the x values, numbers or dates.
     */
    x?: string;
    /**
     * regression: the curve fitted, linear (y = a + bx), log (y = a + b ln x, of x > 0), exp (y = a e^(bx), of y > 0) or poly (a polynomial of `degree`).
     */
    method?: 'linear' | 'log' | 'exp' | 'poly';
    /**
     * regression: the degree of the polynomial of the method poly, 2 by default.
     */
    degree?: number;
}
/**
 * The rows of the values of dims, e.g. { "year": "@globals.year", "land": ["Wien", "Tirol"] }: a value, a reference to a global, null (the rows without a value) or a list of values, every condition holds; other conditions are an expression, e.g. "@year >= 2000 and @land != 'Wien'".
 */
export interface Conditions {
    [k: string]: Value | Value[];
}
/**
 * A control of a global, e.g. { "type": "radio", "global": "scale", "values": ["linear", "log"] }: its value is the one of the global, the parts of the definition are expressions of it.
 */
export interface Control {
    /**
     * Radio buttons, a drop down list, a slider over the entries or hidden, the global is set by the page (the prop globals).
     */
    type?: 'radio' | 'select' | 'slider' | 'hidden';
    /**
     * The global the control sets, the parts of the definition refer to it in expressions, e.g. "=match(@scale, {log: 'log'}, 'linear')".
     */
    global?: string;
    /**
     * The label of the control.
     */
    name?: string | InLanguages;
    /**
     * The id of the control, the global by default; the controls of a parent and its children are merged by it (by the global if one of them has no id), so a child may give only the id and the ids (or values) of the entries it changes.
     */
    id?: string;
    /**
     * The selection is named below the subtitle of the PNG, false for ones which only change the presentation, e.g. shared scales; without it not if the title or the subtitle names its global ({year} or @year), true always.
     */
    inImage?: boolean;
    /**
     * The entries: a list of values or of { "value": ..., "name": ... }, or the values of a column of the data, e.g. { "column": "year" }.
     */
    values?:
        | (ControlValue | string | number)[]
        | {
              column: string;
              /**
               * The format of the names of the values in the locale: of dates a time format, e.g. "%b %Y" (Okt 2026), "%K. Halbjahr %Y", a number format otherwise.
               */
              format?: string;
              /**
               * The column of the names of the values, of the first row of a value, e.g. monthName.
               */
              names?: string;
              /**
               * The column of the default entry: its value (of the first row which has one) is the global unless the state or the page sets another one, also over the one of globals, e.g. the last year of all seasons; the last entry if it is none of them.
               */
              default?: string;
          };
}
/**
 * The text in several languages by their tags, e.g. { "de": "Bevölkerung", "en": "Population" }: the one of `language`, else the one of its language without the region (de of de-AT), else the first one.
 */
export interface InLanguages {
    [k: string]: string;
}
/**
 * An entry, other fields of scalars are names of the templates while it is selected, e.g. {group:short} of a field short of the entry of the global group.
 */
export interface ControlValue {
    /**
     * The value of the global while the entry is selected.
     */
    value?: string | number | boolean | null | unknown[];
    /**
     * The value by default.
     */
    name?: string | InLanguages;
    /**
     * The value by default, of the merge with the entries of a parent.
     */
    id?: string;
    /**
     * Globals which are set when the entry is selected, e.g. a name used by the texts.
     */
    globals?: {
        [k: string]: unknown;
    };
    [k: string]:
        | string
        | number
        | boolean
        | null
        | unknown[]
        | InLanguages
        | {
              [k: string]: unknown;
          }
        | undefined;
}
/**
 * The hover: the dims of its rows (columns) and its box, templates of html, their values are text.
 */
export interface Hover {
    /**
     * The dims of the hover beside the value of the position (its rows of their values, in this order), by default the dims the marks use, of their `by` and their positions x and y (not the ends of ranges, not the ones of the facets); a dim with a `hover` of its own is in it as well, [] only those.
     */
    columns?: string[];
    /**
     * The value of the position (e.g. y of a line, x of horizontal bars) as a cell of the rows, true by default; false shows only the categories and the dims of the columns, e.g. the unsigned values of a population pyramid.
     */
    value?: boolean;
    /**
     * A row of the sum of the stacked values of the position below the rows (true, or its name, e.g. Gesamt), in the format of the values; also {total} of the title.
     */
    total?: boolean | string | InLanguages;
    /**
     * The rows of the nearest position of the axis (position, by default) or the row of the nearest point, e.g. of a scatter plot.
     */
    mode?: `=${string}` | `@${string}` | ('position' | 'point');
    /**
     * The distance of the nearest point in pixels, 30 by default.
     */
    radius?: number;
    /**
     * The rows with a hover, e.g. not the ones of headers, an expression of the row or the values of dims.
     */
    filter?: boolean | string | Conditions;
    /**
     * false: no box of the hover, its highlight and the events stay, e.g. a hover of the highlight only.
     */
    box?: boolean;
    /**
     * false: no line of the position of the hover.
     */
    marker?: boolean;
    /**
     * true: a crosshair, a horizontal and a vertical line across the plot area through the point of the nearest row (of a stacked value the end of its stack), instead of the line of the position, e.g. to read the value at the axis; of cartesian charts, also of the hover of points.
     */
    cross?: boolean;
    /**
     * true: a hover also without rows, e.g. the name of a region without a value.
     */
    empty?: boolean;
    /**
     * The hover is beside the marker of the position (or the center of a region) or at the pointer.
     */
    position?: `=${string}` | `@${string}` | ('marker' | 'pointer');
    /**
     * The side of the hover, by default the one with more space, center on the position, e.g. in the center of a polar plot.
     */
    side?: `=${string}` | `@${string}` | ('left' | 'right' | 'above' | 'below' | 'center');
    offset?: Pair;
    /**
     * The area of the hover, the plot area or the facet with its margins, e.g. the labels of the rows of horizontal bars.
     */
    area?: `=${string}` | `@${string}` | ('plot' | 'facet');
    /**
     * The title, {title} is the default one, e.g. the date, the names of the nearest row (e.g. {x}, the position, or {hi}, the end of a bar of a dim hi), any column of the data and the globals.
     */
    title?: string | InLanguages;
    /**
     * The values of a row beside each other (table, by default) or a line per value, its name at the left (lines), e.g. of a row of many values.
     */
    layout?: `=${string}` | `@${string}` | ('table' | 'lines');
    /**
     * A row instead of the table: {land} the name of a category, {land.unit} another hover prop, {y} the formatted value, {y.value} the value, {x} the position, and the globals.
     */
    row?: string | InLanguages;
}
/**
 * The highlight of the elements, see highlight and others of the marks.
 */
export interface Highlight {
    /**
     * The attributes move to the ones of the highlight in this many milliseconds, e.g. 50.
     */
    transition?: number;
}
/**
 * A dim of a column of the data, the marks and all other parts of the definition refer to its name; x and y (polar also angle and radius) have a scale of their orientation and an axis, false removes them. A dim whose categories or scale color a mark has a legend, "legend": false none. The shorthands range, grid, ticks and tickSpacing are parts of the scale and the axis.
 */
export interface Dim {
    /**
     * The column of the data, can be a template of globals, e.g. "{values}{share}", see controls.
     */
    column?: string;
    /**
     * The title of the legend (the title of the axis is axis.title).
     */
    name?: string | InLanguages;
    /**
     * Without a type it follows from the other parts (categories or a band, point or ordinal scale are categorical, a time or utc scale date, other scales numeric, a dim of the facets categorical, not one only used as `by` of a mark) or from the values of the column: numbers numeric, dates date, otherwise categorical. The usual texts of missing values, e.g. NA, NaN, n/a, -, . or :, are missing values; other texts among numbers are missing values with a warning if the dim has parts of numbers (a number format, a domain or include of numbers, zero, nice, pad, an open domain) or if more than half of the values are numbers and the texts have digits, e.g. 1,234 or <5. Missing and invalid numeric and date values are null, dates are timestamps or strings, a date without a time zone, e.g. 2024-06-01 or 01.06.2024 13:00, is the one of the time zone of the scale, local or UTC (utc). Categorical values are strings of every format of the data, e.g. "2004" of the number 2004 of JSON or parquet.
     */
    type?: `=${string}` | `@${string}` | ('numeric' | 'date' | 'categorical');
    /**
     * The d3 format of the values (a time format of dates), the one of the axis and of the hover without their own, e.g. ",.0f"; or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" in thousands.
     */
    format?: string | InLanguages;
    /**
     * The time format (d3-time-format) the dates of the column are written in, the dim is a date dim: %Q milliseconds since 1970 (e.g. 1704067200000 of a CSV, as a text no date otherwise: texts of digits are also years or ids), %s seconds (also numbers of JSON), e.g. %Y%m%d or %d/%m/%Y; the names of months and days in the locale of the chart. A value of another format is missing (with a warning); the transforms (year, align, format, an order) read the column in it; the values of the definition, e.g. of a domain or of a rule at a date, are read as usual (2024-06-01).
     */
    parse?: string;
    /**
     * Of a date dim of a time or utc scale: a value is the period starting at it, minute, hour, day, week, month, quarter, half (a year), year or a number of them, e.g. "6 months": the domain of the data reaches the end of the last period; @x:scaled (also @x:scaled:center) is the middle of the period of a row, so bars, points, lines and the hover are in the middle of their period, @x:scaled:start and @x:scaled:end are its start and end, @x:step its length in pixels (bars 80% of it by default, @x:band); ticks, grid lines and the values of the definition stay at their dates, e.g. a rule at a date; the hover shows the period, e.g. H2 2023 (%K is the half of the year in formats).
     */
    interval?: string;
    /**
     * The scale of the dim, null or false removes the one of a parent.
     */
    scale?: Scale | Removed;
    /**
     * The axis of the dim, by default of x and y, false (or null) none.
     */
    axis?: Axis | Switch;
    /**
     * The legend, by default of a dim whose categories or scale color a mark (a dim of `by` of a mark in the colors of its categories, of a fill or a stroke), false (or null) none.
     */
    legend?: Legend | Switch;
    /**
     * The dim in the hover, true or {} with its defaults, false (or null) not.
     */
    hover?: DimHover | Switch;
    /**
     * Fixes the domain of the scale, e.g. [0, null]; a null first or last entry is taken from the data, the values are converted as the ones of the data, e.g. dates, and can be references, e.g. to a global. A diverging scale has a middle entry, a threshold scale the values between its classes, a point or band scale its categories in their order.
     */
    domain?: [DomainValue, ...DomainValue[]] | `=${string}` | `@${string}`;
    /**
     * The domain taken from the data includes 0; an end at 0 is not extended (by pad), e.g. of bars, negative values below it; bars and areas from 0 and the radius of points (r) include it by default (false: not, the domain of the data), not of a log scale.
     */
    zero?: boolean;
    /**
     * Rounds the ends of the domain taken from the data, e.g. 0.951 to 1; true for steps of about a tenth of the domain or the number of steps; of dates to the units of the calendar of such steps (e.g. quarters of a few years) or to an interval, e.g. "year" (also "2 years", "quarter", "month"), without the 2% the domain is extended by otherwise.
     */
    nice?: boolean | number | string;
    /**
     * Extends the ends of the domain taken from the data (not fixed ones, e.g. 0 of bars) relative to its size, both (a number) or at the start and the end ([start, end]), positive values extend, e.g. 0.1 of 10% below and above.
     */
    pad?: (number | [number, number]) | `=${string}` | `@${string}`;
    /**
     * Values the domain taken from the data includes, e.g. 0 or 100, a value or a list, also references.
     */
    include?: (DomainValue | DomainValue[]) | `=${string}` | `@${string}`;
    /**
     * The range of the scale in the other direction, e.g. the largest value at the bottom.
     */
    reverse?: boolean;
    /**
     * The range of the scale, see scale.range, e.g. [0, "@height"] of a vertical band from the top.
     */
    range?: (number | string)[] | `=${string}` | `@${string}`;
    /**
     * Lines at the ticks of the axis, see axis.grid.
     */
    grid?: boolean;
    /**
     * The number of the ticks of the axis, see axis.ticks.
     */
    ticks?: NumberValue | None;
    /**
     * A number, a reference "@name", e.g. to a global, or an expression, e.g. of totalWidth.
     */
    tickSpacing?: number | `=${string}` | `@${string}`;
    /**
     * The categories by their key (the value of the column) and their props, e.g. colors, in the order of the legend, the facets and the stacks, a text is the color; the other values of the data follow them (see fromData).
     */
    categories?: {
        [k: string]: CategoryProps | string;
    };
    /**
     * The colors of the categories in their order as the prop color, a d3 scheme, e.g. Tableau10.
     */
    scheme?: string;
    common?: CategoryProps1;
    /**
     * The values of the column which are not listed in categories: categories after them, in the order of the rows ("rows", the default) or ascending, or none (false: the listed ones only, the rows of others are left out).
     */
    fromData?: false | ('rows' | 'ascending');
    /**
     * The order of the categories: the one of categories (keys which are integers ascending first), ascending, descending (numbers by their value), rows (all in the order of the rows of the data, also the listed ones) or a list of keys which are first, also of their colors, the legend, the stacks and the facets; or the order of the positions of a band, point or ordinal scale by the value of a dim of their first row ({ "by": "x", "descending": true }), e.g. bars by their length, the colors of the categories stay.
     */
    order?:
        | (`=${string}` | `@${string}` | ('ascending' | 'descending' | 'rows'))
        | Key[]
        | {
              /**
               * The dim of the values, e.g. x of bars by their length.
               */
              by: string;
              descending?: boolean;
          };
    /**
     * The props of the categories by their rank in the order: of the first one, the second one, ..., the last entry is the one of all others, e.g. the newest year red; or the name of such a list of the defaults (ranks), e.g. the dashes of the lines of a house style.
     */
    ranks?: CategoryProps[] | string;
}
/**
 * The scale of a dim, by default of its type and its position (x and y, polar angle and radius, have a scale of the orientation of their name); its domain is the one of the dim (domain, zero, nice, pad, include, reverse, order).
 */
export interface Scale {
    /**
     * The scale of another dim, e.g. "y", the values of this one are positions on it too, e.g. the other end of a band, and they are in its domain, without the other parts of a scale.
     */
    of?: string;
    /**
     * By default linear for a numeric dim, time for a date one, band (bars) or point for a categorical position and ordinal for other categorical ones. A d3 scale, continuous scales and the ones of classes (quantize, quantile, threshold) need a numeric or date dim, point and band a categorical one, ordinal ones are of any values, e.g. colors of categories, positions of dates need a time or utc scale.
     */
    type?:
        | `=${string}`
        | `@${string}`
        | (
              | 'band'
              | 'diverging'
              | 'divergingLog'
              | 'divergingPow'
              | 'divergingSqrt'
              | 'divergingSymlog'
              | 'identity'
              | 'linear'
              | 'log'
              | 'ordinal'
              | 'point'
              | 'pow'
              | 'quantile'
              | 'quantize'
              | 'radial'
              | 'sequential'
              | 'sequentialLog'
              | 'sequentialPow'
              | 'sequentialQuantile'
              | 'sequentialSqrt'
              | 'sequentialSymlog'
              | 'sqrt'
              | 'symlog'
              | 'threshold'
              | 'time'
              | 'utc'
          );
    /**
     * null: no position, e.g. a y dim of the sizes of points. Places the scale on the plot, horizontal and vertical in the cartesian coordinate system, angular and radial in the polar one.
     */
    orientation?: `=${string}` | `@${string}` | ('horizontal' | 'vertical' | 'angular' | 'radial' | null);
    /**
     * The domain taken from the data is symmetric around this value, e.g. 0 of changes; the middle of a diverging scale.
     */
    center?: number | string | null;
    /**
     * The end of the classes of a threshold scale they include, the lower one (left, value >= limit) or the upper one (right, value > limit).
     */
    closed?: `=${string}` | `@${string}` | ('left' | 'right');
    domainAbs?: Pair1;
    /**
     * The conditions of the filter of the definition (their dims, true all) the domain taken from the data ignores, e.g. ["month"] of a slider over months: the scale is the same for all months, the marks draw the rows of the month.
     */
    domainIgnores?: boolean | string[];
    /**
     * By default the width or height of the plot, e.g. colors, references to the sizes of the coordinate system, e.g. "@radius"; also `range` of the dim.
     */
    range?: (number | string)[] | `=${string}` | `@${string}`;
    /**
     * Band and point scales: the space between the categories and at the ends in steps, 0.4 by default; of a point scale of angles the place of the first category in steps, half a step after the top (0.5) by default, 0 at the top, e.g. of a radar chart.
     */
    padding?: number;
    /**
     * A number, a reference "@name", e.g. to a global, or an expression, e.g. of totalWidth.
     */
    step?: number | `=${string}` | `@${string}`;
    /**
     * The categories of a band or point scale in groups of the values of a dim of their rows, with a space between the groups.
     */
    groups?: {
        /**
         * The dim of the groups, e.g. a column of the group of a row.
         */
        by: string;
        /**
         * The space between the groups in steps of the categories, 1 by default.
         */
        padding?: number;
    };
    /**
     * The space at the start and the end of the range in pixels (of positions), a number for both or [start, end], e.g. so the first and the last point are not at the edges of the plot area.
     */
    inset?: (NumberValue | [NumberValue, NumberValue]) | `=${string}` | `@${string}`;
    /**
     * The colors of a sequential or diverging scale, a d3 interpolator, e.g. Blues, Viridis or RdYlGn.
     */
    interpolator?: string;
    /**
     * The colors of the range, a d3 scheme, e.g. Blues or Tableau10.
     */
    scheme?: string;
    /**
     * The number of colors of a scheme of several sizes, by default the number of classes of a threshold scale or 5.
     */
    classes?: number;
}
/**
 * The axis of a dim of a position, x and y have one by default.
 */
export interface Axis {
    /**
     * top, bottom, left or right of the cartesian coordinate system, angular (around the circle) or radial (from the center) of the polar one.
     */
    position?: `=${string}` | `@${string}` | ('top' | 'bottom' | 'left' | 'right' | 'angular' | 'radial');
    /**
     * Cartesian axes: the line of the axis at this value of the dim of the other axis, e.g. 0 of an axis of x at y = 0 or a date of an axis of y, converted as the values of the data, also a reference to a global (e.g. "@base"), null at the edge, by default the one of the defaults (e.g. "bandAxis": { "at": 0 }); a value outside of the domain of the other scale leaves it at its edge (`position`, also the side of its labels and tick marks).
     */
    at?: number | string | null;
    /**
     * The angle of a radial axis in degrees, clockwise from the top, 0 by default.
     */
    angle?: number;
    /**
     * The grid lines of a radial axis, circles or polygons through the ticks of the angle, e.g. of radar charts.
     */
    gridShape?: `=${string}` | `@${string}` | ('circle' | 'polygon');
    /**
     * The number of the ticks, null for the ones of tickSpacing, e.g. of a parent; also `ticks` of the dim.
     */
    ticks?: NumberValue | None;
    /**
     * A number, a reference "@name", e.g. to a global, or an expression, e.g. of totalWidth.
     */
    tickSpacing?: number | `=${string}` | `@${string}`;
    /**
     * Fixed ticks, converted as the values of the data, categories as strings, e.g. [2004, 2008] or ["2004", "2008"] of the years of any format of the data, the ones outside of the domain or which are no category of a band or point scale are left out, also an expression, e.g. steps of totalWidth; all of them are labelled (other labels which overlap show every n-th one).
     */
    values?: unknown[] | `=${string}` | `@${string}`;
    /**
     * A d3 number or time format, or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" of an axis in thousands.
     */
    format?: string | InLanguages;
    /**
     * The props of the labels of the ticks (svg attributes and text), of the props of the categories of the tick and of the categories of its row of the dims `by`, its values and the names of the facet, e.g. { "by": ["level"], "props": { "font-weight": "@weight", "text": "@short", "max-width": 300 } }, of all axes, e.g. { "props": { "fill": "#777", "font-size": 10, "stroke-width": 2 } } of the values of a radial axis in the background, the stroke and its width replace the halo of the labels of radial axes.
     */
    labels?: {
        /**
         * The dims of categories whose props the labels have, of the categories of the row of the tick, a dim or a list of them, as `by` of a mark.
         */
        by?: string | string[];
        props?: Props;
        /**
         * Of an axis at a value (`at`): the labels at the edge of the plot area (edge, by default), only the line and the tick marks at the value, or with them (axis), without the label where the other axis crosses, the label of a category of bars only on its side (e.g. negative ones below a bottom axis at 0) on the other side of the line.
         */
        at?: `=${string}` | `@${string}` | ('edge' | 'axis');
        /**
         * Angular axes: the labels along the circle, centered at the tick (true) or between it and the next one (between), e.g. the names of the months, the ones of the lower half are not upside down.
         */
        curved?: boolean | 'between';
        /**
         * Cartesian axes of the periods of dates (`interval`): the labels in the middle of their period (of a format of a coarser unit, years "%Y" of half years, in the middle of the unit, a tick at its start) (true, the default of the periods of bars, which are bands as the categories of bars: no label at the end of the domain and no tick marks by default, those of `tickMarks` at the starts of the periods) or at the starts of the periods (false, the default of other marks, with a label at the end of the domain). Continuous axes of dates (no `interval`, e.g. daily lines with monthly ticks): true puts the label of a tick in the middle of its unit of the calendar (the one its format names: month of "%b %y", quarter of "Q%q", year of "%Y"; else the one of the ticks), the tick marks stay; of ticks of several units (every third month) every unit gets a tick mark, the ticks keep their labels in the middle of their units.
         */
        between?: boolean;
    };
    /**
     * The tick marks: false leaves them out (the labels stay at their places), their length (size, 9 pixels across the line of cartesian axes, 6 outside of the circle of angular ones by default, the labels move with it), the part of it inside the plot area (inset, by default 4 pixels of bottom and right axes, 5 of top and left ones, 0 of angular ones, e.g. 0 for marks outside only) and their props (svg attributes of the names of the facet), e.g. { "props": { "stroke": "var(--gen-vis-grid-color)" } }, radial axes have none.
     */
    tickMarks?:
        | false
        | {
              /**
               * Their length in pixels.
               */
              size?: number;
              /**
               * The pixels of their length inside the plot area.
               */
              inset?: number;
              props?: Props;
          };
    /**
     * The props of the line of the axis (svg attributes, its class is domain, a circle of an angular axis) of the names of the facet, e.g. { "props": { "stroke-opacity": 0.4 } } or { "props": { "stroke": "none" } } of none.
     */
    line?: {
        props?: Props;
    };
    /**
     * A number, a reference "@name", e.g. to a global, or an expression, e.g. of totalWidth.
     */
    rotate?: number | `=${string}` | `@${string}`;
    /**
     * Lines at the ticks; also `grid` of the dim.
     */
    grid?: boolean;
    /**
     * The title of the axis, a text is its name, e.g. "Revenue" is { "name": "Revenue" }.
     */
    title?:
        | string
        | {
              name?: string | InLanguages;
              /**
               * The distance from the axis in pixels, by default of cartesian axes 8 pixels inside the edge of the margin, of radial axes 16 pixels outside of the circle (see the prop defaults).
               */
              offset?: number;
              /**
               * Of a vertical axis: beside it, rotated, in the middle of the range of its scale (side), or horizontal above its range (top), e.g. the unit at the top left, starting at the distance offset from the axis.
               */
              position?: `=${string}` | `@${string}` | ('side' | 'top');
              /**
               * Of a title at the top: its distance above the range of the scale, 8 pixels by default.
               */
              gap?: number;
          };
    /**
     * The gap between the tick marks and the labels in pixels, also of polar axes, 3 by default (see the prop defaults).
     */
    padding?: number;
}
/**
 * Svg attributes (and text), values, references "@name", expressions or nested props, e.g. d of a path.
 */
export interface Props {
    [k: string]: PropEntry;
}
/**
 * Toggles of the categories of the dim (a legend of the colors of its scale of a dim with a scale), {} is one of the defaults.
 */
export interface Legend {
    /**
     * The place of the legend, above or below the plots or beside them, the plots have the rest of the width, an expression of totalWidth (the width of the visualisation), e.g. below the plots of a phone.
     */
    position?: `=${string}` | `@${string}` | ('top' | 'bottom' | 'left' | 'right');
    /**
     * The direction of the scale of the colors, a vertical one has the high values at the top, an expression of totalWidth (the width of the visualisation).
     */
    orientation?: `=${string}` | `@${string}` | ('horizontal' | 'vertical');
    /**
     * Of a legend of the colors of a threshold, quantize or quantile scale: a label per class in its middle, e.g. < 50, 50–100, ≥ 300, instead of ticks at the limits.
     */
    classes?: boolean;
    /**
     * Only the entries of the categories of the rows after the filter, e.g. of the selected year, also the hidden ones.
     */
    onlyData?: boolean;
    /**
     * The length of the scale of the colors in pixels.
     */
    size?: number;
    /**
     * The ticks of a gradient of colors, e.g. [0, 50, 100].
     */
    values?: number[];
    /**
     * The labels of the scale of colors after it (below, right of a vertical one) or before it.
     */
    labels?: `=${string}` | `@${string}` | ('before' | 'after');
    /**
     * The format of the values of the colors of a scale, by default the one of the hover.
     */
    format?: string | InLanguages;
    /**
     * An entry of the regions without a value beside the colors of a scale, e.g. { "name": "no data", "color": "#EEE" }.
     */
    missing?: {
        name: string | InLanguages;
        /**
         * By default #EEE.
         */
        color?: string;
    };
    symbol?: LegendSymbol;
    /**
     * HTML attributes of the entries, e.g. a title, props of the categories.
     */
    props?: {
        [k: string]: Value;
    };
}
export interface SymbolElements {
    /**
     * The width and the height of the box in pixels.
     */
    size?: number;
    /**
     * The width of the box, size by default.
     */
    width?: number;
    /**
     * The height of the box, size by default.
     */
    height?: number;
    /**
     * The svg elements of the symbol, in their order.
     */
    elements?: {
        /**
         * An svg element, e.g. line or circle.
         */
        type: string;
        props?: Props;
    }[];
}
/**
 * The dim in the hover (also {} for its defaults), the format of its value; null or false removes it, e.g. of a parent.
 */
export interface DimHover {
    /**
     * false: the value is a name of the templates of the hover (e.g. {half} of the title), without a cell of the table.
     */
    cell?: boolean;
    /**
     * By default the format of the axis.
     */
    format?: string | InLanguages;
    /**
     * The columns of the entries of a categorical dim, name by default.
     */
    props?: {
        [k: string]: Value;
    };
    /**
     * The rows of the hover of the categories of a categorical dim.
     */
    row?: {
        /**
         * CSS properties of the row of a category, props of the props of the categories, e.g. { "font-style": "@hoverStyle" }, the nearest row stays bold.
         */
        props?: {
            [k: string]: Value;
        };
    };
}
/**
 * The props of a category (name, color, visible, legend, symbol and any attribute of the marks of the category, e.g. "stroke-width"), a text is its color.
 */
export interface CategoryProps {
    /**
     * The key by default.
     */
    name?: string | InLanguages;
    /**
     * The color of the category, the fill and stroke of its marks by default.
     */
    color?: string;
    /**
     * false: hidden at the start, the legend shows it.
     */
    visible?: boolean;
    /**
     * false: the category has no entry in the legend, it stays visible, e.g. headers.
     */
    legend?: boolean;
    /**
     * The symbol before the name of a category: auto (the default) of the marks of the categories (a box of their bars or areas, a line of their lines, a dot of their points), line, rect or circle in its color with the style of the first mark of its kind of the categories (e.g. the dash and the width of the lines), or the svg elements, drawn in a box of width x height pixels (size both, by default the one of the defaults of the chart, 16) from 0, 0, at the middle of the capitals of the name; null (or an object without elements) is none, e.g. instead of the one of a parent.
     */
    symbol?:
        | null
        | (`=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto'))
        | {
              /**
               * The shape of the symbol, auto the one of the marks of the category.
               */
              type: `=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto');
              /**
               * The width and the height of the box in pixels.
               */
              size?: number;
              /**
               * The width of the box, size by default, e.g. a longer line of a dash.
               */
              width?: number;
              /**
               * The height of the box, size by default.
               */
              height?: number;
              props?: Props;
              elements?: Elements;
          }
        | SymbolElements;
    [k: string]:
        | Value
        | string
        | InLanguages
        | boolean
        | null
        | (`=${string}` | `@${string}`)
        | 'line'
        | 'rect'
        | 'circle'
        | 'auto'
        | {
              /**
               * The shape of the symbol, auto the one of the marks of the category.
               */
              type: `=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto');
              /**
               * The width and the height of the box in pixels.
               */
              size?: number;
              /**
               * The width of the box, size by default, e.g. a longer line of a dash.
               */
              width?: number;
              /**
               * The height of the box, size by default.
               */
              height?: number;
              props?: Props;
              elements?: Elements;
          }
        | SymbolElements
        | undefined;
}
/**
 * The props of a category (name, color, visible, legend, symbol and any attribute of the marks of the category, e.g. "stroke-width"), a text is its color.
 */
export interface CategoryProps1 {
    /**
     * The key by default.
     */
    name?: string | InLanguages;
    /**
     * The color of the category, the fill and stroke of its marks by default.
     */
    color?: string;
    /**
     * false: hidden at the start, the legend shows it.
     */
    visible?: boolean;
    /**
     * false: the category has no entry in the legend, it stays visible, e.g. headers.
     */
    legend?: boolean;
    /**
     * The symbol before the name of a category: auto (the default) of the marks of the categories (a box of their bars or areas, a line of their lines, a dot of their points), line, rect or circle in its color with the style of the first mark of its kind of the categories (e.g. the dash and the width of the lines), or the svg elements, drawn in a box of width x height pixels (size both, by default the one of the defaults of the chart, 16) from 0, 0, at the middle of the capitals of the name; null (or an object without elements) is none, e.g. instead of the one of a parent.
     */
    symbol?:
        | null
        | (`=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto'))
        | {
              /**
               * The shape of the symbol, auto the one of the marks of the category.
               */
              type: `=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto');
              /**
               * The width and the height of the box in pixels.
               */
              size?: number;
              /**
               * The width of the box, size by default, e.g. a longer line of a dash.
               */
              width?: number;
              /**
               * The height of the box, size by default.
               */
              height?: number;
              props?: Props;
              elements?: Elements;
          }
        | SymbolElements;
    [k: string]:
        | Value
        | string
        | InLanguages
        | boolean
        | null
        | (`=${string}` | `@${string}`)
        | 'line'
        | 'rect'
        | 'circle'
        | 'auto'
        | {
              /**
               * The shape of the symbol, auto the one of the marks of the category.
               */
              type: `=${string}` | `@${string}` | ('line' | 'rect' | 'circle' | 'auto');
              /**
               * The width and the height of the box in pixels.
               */
              size?: number;
              /**
               * The width of the box, size by default, e.g. a longer line of a dash.
               */
              width?: number;
              /**
               * The height of the box, size by default.
               */
              height?: number;
              props?: Props;
              elements?: Elements;
          }
        | SymbolElements
        | undefined;
}
/**
 * A mark, a layer of the chart: its type, the dims of its channels (x, y, ...) and its options; its style (fill, stroke, opacity, stroke-width, fill-opacity, stroke-opacity, stroke-dasharray) and the attributes of its type, e.g. text and font-size of texts, r of points, are its keys too, of a dim, a value or an expression of the row, the props of its categories, the names of the facet and the globals (e.g. "stroke-width": 2, "fill": "@color"); every other attribute of svg is one of `props`. The keys of a mark are the ones of its type.
 */
/**
 * A mark of a type: the keys of every mark (MarkGeneralKeys) and the ones of its type, see MarkKeys
 */
export type Mark =
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'cx' | 'cy' | 'r' | 'stack' | 'dodge' | 'orientation'> & { type: 'svg:circle' | 'circle' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x1' | 'y1' | 'x2' | 'y2' | 'stack'> & { type: 'svg:line' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'width' | 'height' | 'stack'> & { type: 'svg:rect' | 'cell' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'text' | 'font-size' | 'font-weight' | 'dx' | 'dy' | 'stack' | 'dodge' | 'spread' | 'orientation' | 'anchor' | 'place' | 'fit' | 'overlap' | 'halo'> & { type: 'svg:text' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'd' | 'stack' | 'curve' | 'gaps' | 'ends'> & { type: 'cartesian:line' | 'line' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'd' | 'stack' | 'curve' | 'gaps'> & { type: 'cartesian:area' | 'area' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'dodge' | 'orientation' | 'label'> & { type: 'cartesian:rule' | 'rule' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'label'> & { type: 'cartesian:rect' | 'rect' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'width' | 'height' | 'stack' | 'dodge' | 'orientation'> & { type: 'cartesian:bar' | 'bar' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'd' | 'stack' | 'curve'> & { type: 'polar:line' | 'polar:area' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'width' | 'angle' | 'startAngle' | 'endAngle' | 'innerRadius' | 'outerRadius' | 'padAngle' | 'cornerRadius' | 'stack' | 'label'> & { type: 'polar:arc' | 'arc' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'label'> & { type: 'polar:rule' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'r' | 'angle' | 'radius' | 'stack'> & { type: 'polar:circle' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'angle' | 'radius' | 'innerRadius' | 'outerRadius' | 'text' | 'font-size' | 'font-weight' | 'dx' | 'dy' | 'stack' | 'spread' | 'anchor' | 'place' | 'fit' | 'overlap' | 'halo'> & { type: 'polar:text' })
    | (Pick<MarkKeys, MarkGeneralKeys> & { type: 'geo:base' | 'geo:region' | 'base' | 'region' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'lon' | 'lat' | 'r'> & { type: 'geo:circle' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'lon' | 'lat' | 'text' | 'font-size' | 'font-weight' | 'dx' | 'dy' | 'anchor' | 'place' | 'fit' | 'overlap' | 'halo'> & { type: 'geo:text' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'object' | 'borders'> & { type: 'geo:mesh' | 'mesh' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'lon' | 'lat' | 'angle' | 'radius' | 'innerRadius' | 'outerRadius' | 'text' | 'font-size' | 'font-weight' | 'dx' | 'dy' | 'stack' | 'dodge' | 'spread' | 'orientation' | 'anchor' | 'place' | 'fit' | 'overlap' | 'halo'> & { type: 'label' | 'text' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'lon' | 'lat' | 'cx' | 'cy' | 'r' | 'angle' | 'radius' | 'stack' | 'dodge' | 'orientation'> & { type: 'point' })
    | (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'x0' | 'x1' | 'y0' | 'y1' | 'dodge' | 'size' | 'orientation' | 'label'> & { type: 'tick' })
    | (MarkKeys & { type?: `${string}:${string}` | `=${string}` | null });
/**
 * The keys of every mark: its options, its style and props.
 */
export type MarkGeneralKeys = 'type' | 'id' | 'by' | 'filter' | 'data' | 'dataFormat' | 'select' | 'order' | 'layer' | 'before' | 'facet' | 'once' | 'clip' | 'canvas' | 'highlight' | 'others' | 'legend' | 'fill' | 'stroke' | 'opacity' | 'stroke-width' | 'fill-opacity' | 'stroke-opacity' | 'stroke-dasharray' | 'props';
export interface MarkKeys {
    /**
     * The type of the mark, line, area, bar, rule, rect, tick, point, label, text or cell of cartesian charts, arc and rule of polar ones, base, region, mesh of maps, with the default attributes of the type, a definition writes only the ones which differ.
     */
    type?:
        | `=${string}`
        | `@${string}`
        | null
        | (
              | 'arc'
              | 'area'
              | 'bar'
              | 'base'
              | 'cell'
              | 'circle'
              | 'label'
              | 'line'
              | 'mesh'
              | 'point'
              | 'rect'
              | 'region'
              | 'rule'
              | 'text'
              | 'tick'
          )
        | (
              | 'svg:circle'
              | 'svg:line'
              | 'svg:rect'
              | 'svg:text'
              | 'cartesian:line'
              | 'cartesian:area'
              | 'cartesian:rule'
              | 'cartesian:rect'
              | 'cartesian:bar'
              | 'polar:line'
              | 'polar:area'
              | 'polar:arc'
              | 'polar:rule'
              | 'polar:circle'
              | 'polar:text'
              | 'geo:base'
              | 'geo:region'
              | 'geo:circle'
              | 'geo:text'
              | 'geo:mesh'
          )
        | `${string}:${string}`;
    /**
     * The class and the data-mark of the group of the mark, mark-<index> by default, the marks of a parent are merged by their ids, null as the type of a child removes the mark of its id.
     */
    id?: string;
    /**
     * The rows are grouped by this dim or these dims, e.g. a line per category, the props of their categories are known to the attributes (@color, @name, ...).
     */
    by?: string | string[];
    /**
     * The dim of the horizontal position (x by default); a number or an expression which reads no pixels is a value on the scale of x, an expression of pixels (e.g. "=@x:scaled + 4", "=@plot:left") the position, "=literal(n)" n pixels.
     */
    x?: string | number;
    /**
     * The dim of the vertical position (y by default); a number or an expression which reads no pixels is a value on the scale of y, an expression of pixels (e.g. "=@y:scaled - 4", "=@plot:top") the position, "=literal(n)" n pixels.
     */
    y?: string | number;
    /**
     * The start of a bar, an area, a rule or a rect (a dim, a number on the scale of x), e.g. the start of a class of a bin, of bars and areas 0 by default; of a rect (of an arc of a polar chart: its angle) from the start of the band or the period of its value, the edge of the plot area without it, e.g. "=literal('2022-02-24')" of a band from a date to the end.
     */
    x0?: string | number;
    /**
     * The end of a bar of a class of a bin, of an area, of a rule or of a rect (a number on the scale of x, of a rect to the end of the band or the period of its value); of svg:line the x of its start (pixels, e.g. "@lo:scaled").
     */
    x1?: string | number;
    /**
     * The start of a bar, an area, a rule or a rect (a dim, a number on the scale of y); of bars and areas 0 by default, e.g. "lo" of an error bar; of an arc of a polar chart its inner radius, a ring.
     */
    y0?: string | number;
    /**
     * The end of a bar, an area or a rule, e.g. the upper edge of a band; of bars and areas by default the value of y (a number on the scale of y), e.g. "hi" of an error bar; of svg:line the y of its start.
     */
    y1?: string | number;
    /**
     * Of a map: the dim of the longitude of a point or a text, or an expression of the row.
     */
    lon?: string | number;
    /**
     * Of a map: the dim of the latitude, or an expression of the row.
     */
    lat?: string | number;
    /**
     * svg:line: the x of its end, e.g. "@hi:scaled".
     */
    x2?: string | number;
    /**
     * svg:line: the y of its end.
     */
    y2?: string | number;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    cx?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    cy?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    r?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    width?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    height?: string | number | boolean | null;
    /**
     * Lines and areas: the points of the path, a position of a row, replacing the ones of the channels, e.g. { "y0": "@lo:scaled" } of an area, of polar ones { "innerRadius": "=@radius * 0.3" }.
     */
    d?: {
        [k: string]: PropEntry;
    };
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    angle?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    radius?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    startAngle?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    endAngle?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    innerRadius?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    outerRadius?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    padAngle?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    cornerRadius?: string | number | boolean | null;
    /**
     * Texts: the text of a row, an expression or a template of the row and the globals, e.g. "@y:formatted", "=format(@y, ',.0f')" or "{name}: {y}", or a text in several languages; a text without one is empty.
     */
    text?: InLanguages | Value;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'font-size'?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'font-weight'?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    dx?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    dy?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    fill?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    stroke?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    opacity?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'stroke-width'?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'fill-opacity'?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'stroke-opacity'?: string | number | boolean | null;
    /**
     * A value, a reference "@name" or an expression in its string syntax ("=...").
     */
    'stroke-dasharray'?: string | number | boolean | null;
    /**
     * Stacks the values of the mark (bars, areas, arcs) by the groups of `by`, the first category nearest to 0 (above and below it), true all rows or the condition of the rows which are stacked, the others have their own value as start and end; "diverging" stacks all rows, the negative values in the reverse order: the categories run in their order from the negative end to the positive one, e.g. the answers of a Likert scale; { "by": dim } at the positions of another dim, e.g. the classes of a bin. Every stacked mark draws its stacks, also of a second value dim. Lines, points and texts are placed on the stack of the bars, areas and arcs of their dim (a text at the end of its segment, centered in its middle), without one they stack the dim themselves; another mark (an element of svg) stacks the dims of the stacks it reads, e.g. "@y:end:scaled".
     */
    stack?:
        | boolean
        | 'diverging'
        | `=${string}`
        | `@${string}`
        | {
              /**
               * The dim of the positions of the stacks, e.g. the start of the class of a bin (lo) of a histogram whose x are the values of the rows; rows without a value of it are not stacked.
               */
              by: string;
              /**
               * The rows which are stacked, as `stack` itself (true by default).
               */
              rows?: boolean | 'diverging' | `=${string}` | `@${string}` | Conditions;
          }
        | Conditions;
    /**
     * Bars: the groups of `by` (true, the first one) or of this dim beside each other in the band of their position, with `stack` a stack per slot; texts, points and rules (true or a dim): at the middle of the slot of their category, e.g. labels or error bars of dodged bars.
     */
    dodge?: boolean | string;
    /**
     * Texts: the texts are moved apart to at least this distance in pixels (vertically, of polar charts along the radius), e.g. labels at the ends of lines.
     */
    spread?: number;
    /**
     * tick: its length, the share of the band of its category (or of the slot of a dodged one), 1 by default, e.g. 0.5 of a target narrower than its bar.
     */
    size?: number;
    /**
     * Bars: horizontal bars (the values of x, the categories of y), by default of a categorical y or of a continuous x (e.g. zero) and a y which is not.
     */
    orientation?: `=${string}` | `@${string}` | ('horizontal' | 'vertical');
    /**
     * Texts and labels: the text beside its position, after it (end, e.g. of horizontal bars), before it (start), above it (top), below it (bottom), on it (center) or at a corner, above and after it (top-end), ...; inside: in the middle of its bar (with `stack` of the bars: of its segment), of its slice of a pie (with `stack`) or of its wedge of a rose, shown if it fits, else left out, or beyond the bar or the slice with `"text-overflow": "outside"`.
     */
    anchor?:
        | `=${string}`
        | `@${string}`
        | (
              | 'start'
              | 'end'
              | 'top'
              | 'bottom'
              | 'center'
              | 'top-start'
              | 'top-end'
              | 'bottom-start'
              | 'bottom-end'
              | 'inside'
          );
    /**
     * The rows of the mark, an expression of the row or the values of dims, see filter of the definition.
     */
    filter?: boolean | string | Conditions;
    /**
     * The interpolation of the paths and areas between their points, monotoneX is smooth without overshooting the values, the closed ones connect the last point with the first one, e.g. of radar charts; round (polar charts) runs around the center: the angle and the radius change evenly between two points, the same values are on a circle, e.g. of the months of a year.
     */
    curve?:
        | `=${string}`
        | `@${string}`
        | (
              | 'linear'
              | 'monotoneX'
              | 'natural'
              | 'catmullRom'
              | 'basis'
              | 'step'
              | 'stepBefore'
              | 'stepAfter'
              | 'linearClosed'
              | 'catmullRomClosed'
              | 'basisClosed'
              | 'round'
          );
    /**
     * Rows of the mark instead of the ones of the data, e.g. events, with the names of the dims or their columns and others, e.g. a label, or the url of a file of them. The values of rows of the definition are expressions, e.g. references to globals.
     */
    data?:
        | string
        | {
              [k: string]: unknown;
          }[];
    /**
     * The format of the url of the data, by default the one of its extension, see dataFormat of the definition.
     */
    dataFormat?:
        | {
              /**
               * The format, by default the one of the extension of the url.
               */
              type?: 'csv' | 'tsv' | 'json' | 'parquet';
              /**
               * The decimal separator of the numbers of CSV and TSV, e.g. ",", by default the other one of "." and "," than `thousands`, else "," of CSV of semicolons and "." of others.
               */
              decimal?: string;
              /**
               * The separator of thousands of the numbers of CSV and TSV, e.g. "." of 1.234,5 (the decimal is a comma), "," of 1,234.5, "'" or " "; numbers of groups of three digits.
               */
              thousands?: string;
          }
        | ('csv' | 'tsv' | 'json' | 'parquet');
    /**
     * One row of every group: the first or the last one along the dim of x (as the points of a line, see order), or the one with the least or the most value of a dim, e.g. labels at the ends of lines.
     */
    select?:
        | (`=${string}` | `@${string}` | ('first' | 'last'))
        | {
              min?: string;
              max?: string;
          };
    /**
     * Lines and areas (and the first and the last row of select): the order of the points, along x (the angle of polar charts) by default, along y if y is categorical and x is not; along a categorical dim in the order of its categories, a continuous one ascending; rows keeps the order of the rows, e.g. of a connected scatter plot. Texts of overlap false: { "by": dim, "descending": true } the ones which have their place first, by default the ones of the largest points.
     */
    order?:
        | (`=${string}` | `@${string}` | ('x' | 'y' | 'rows'))
        | {
              /**
               * The dim of the values, e.g. the population.
               */
              by: string;
              descending?: boolean;
          };
    /**
     * below: below the axes and grid lines, above: above the other marks, between them by default; in its layer the marks are drawn in their order.
     */
    layer?: `=${string}` | `@${string}` | ('below' | 'above');
    /**
     * The facets of the mark, a key or a list of them, all by default; of a grid also the values of the dims of its rows and columns, e.g. { "group": "Bau" } (a column, a row or a cell).
     */
    facet?: {
        [k: string]: unknown;
    };
    /**
     * One element per facet, of no row: its attributes are the names of the facet, e.g. a header or a unit label at the edge of the plot area, "y": "@plot:top", "text": "@facet:name". A mark whose channels and attributes are the same for all rows (no reference to a dim or a column) and without "by" is drawn once without it, e.g. a rule at a value; false draws it once per row.
     */
    once?: boolean;
    /**
     * The place of texts: of maps the pole or the centroid of the feature, of others inside the bands of an area mark ({ "in": its id }).
     */
    place?:
        | (`=${string}` | `@${string}` | ('pole' | 'centroid'))
        | {
              /**
               * The id of the area mark (cartesian or polar), its bands are the ones of the same categories.
               */
              in: string;
              /**
               * A value of x (of the angle of polar charts) the labels are near of the places of the same room, by default the middle of the positions of their rows.
               */
              near?: {
                  [k: string]: unknown;
              };
              /**
               * The pixels around a text inside its band, besides the halo.
               */
              padding?: number;
          };
    /**
     * geo:text: only the labels which fit into the area around the pole of their feature (estimated of their characters and font size), also of place centroid; texts of place in: true (default) leaves out a label without room in its band, false places it where it violates the least.
     */
    fit?: boolean;
    /**
     * Texts: false leaves out the ones which overlap a point, a bar or another text; without an anchor a text is at the first free side of its point (in it, beside, above, below it), rather where it crosses no line, e.g. the names of the bubbles of a scatter plot or of the cities of a map. The labels of regions: false leaves out the labels which overlap the one of a larger area, so a map needs no list of the labels shown; texts of place in: false (default) places the labels apart, true lets them overlap.
     */
    overlap?: boolean;
    /**
     * Lines and areas: the step of their points along x (of a vertical line along y), a number of a numeric dim, an interval of a date one, e.g. "month" or "3 months": the line breaks where a step is missing, where the next point is more than one and a half steps away, e.g. the months left out of an event study, without rows of missing values.
     */
    gaps?: number | string;
    /**
     * Of the stairs of a line of x0 and x1: down to the base at both ends (base) or from the first step to the last one (open), e.g. of shares.
     */
    ends?: `=${string}` | `@${string}` | ('base' | 'open');
    /**
     * Clips the elements of the mark to the plot area, e.g. the lines and bars of values outside of a fixed `domain`, which are drawn over the axes and the margins otherwise; also the half of a stroke or a point at its edge.
     */
    clip?: boolean;
    /**
     * Draws the circles or rects of the mark (points, bars, cells) on a canvas instead of an element each: by default from 2,000 in a facet on, true always, false never, e.g. of a page which looks for the elements. The picture, the styles, the hover and the highlight are the same; images (SVG, PNG, PDF) have the elements.
     */
    canvas?: boolean;
    /**
     * Texts (also of maps): a halo behind the texts in the color of --gen-vis-halo-color, true (3 pixels) or its width, the stroke attributes of the mark replace its stroke.
     */
    halo?: boolean | number;
    /**
     * geo:mesh: the object of the TopoJSON of the borders, the one of the geometry by default, e.g. the states above the districts.
     */
    object?: string;
    /**
     * geo:mesh: all borders, the ones between two features (inner) or the outline (outer).
     */
    borders?: `=${string}` | `@${string}` | ('all' | 'inner' | 'outer');
    /**
     * Right before the mark of this id, in its layer, e.g. lines above the bars but below the labels whose halo cuts them.
     */
    before?: string;
    /**
     * Rules, rects and arcs: a label of each element, a text (a template of the globals) or its text and its position ({ "text", "position" }), e.g. "Projection" of a rect from a date on; the labels of a facet do not overlap, a label which would overlap one before moves by a line (down from the top of the plot area, else up); styled by .vis-mark-label (--gen-vis-label-color).
     */
    label?:
        | {
              /**
               * The text of the label, a template of the globals.
               */
              text?: string | InLanguages;
              /**
               * Cartesian charts: the label inside the plot area (default: at the top of a vertical rule beside it, at the right end of a horizontal rule above it, at the top left corner of a rect) or outside of it: above the plot area, centered, of a rule or a rect of values of x (e.g. boundary lines with their labels above the plot), right of it, in the middle, of one of y; the margins grow to fit it.
               */
              position?: 'inside' | 'outside';
          }
        | InLanguages
        | string;
    /**
     * The name of the mark in the legend (a template of the globals, or in several languages), an entry with a symbol of it after the legends of the dims: a vertical line of a rule at a value of x, a horizontal one of others, a box of a rect, a bar, an area or an arc, a dot of a point; one entry per name, e.g. "Target" of a rule at a value.
     */
    legend?: string | InLanguages;
    /**
     * The attributes of the elements of the category of the hover or of the entry of the legend, e.g. { "stroke-width": 3 }, mode: the elements of the category (group, default) or only the one of its row (row), e.g. a segment of a stacked bar.
     */
    highlight?: {
        mode?: 'group' | 'row';
        [k: string]: PropEntry | 'group' | 'row' | undefined;
    };
    /**
     * The attributes of the other elements of the mark while an element is highlighted, e.g. { "opacity": 0.3 }.
     */
    others?: {
        [k: string]: PropEntry;
    };
    props?: Props1;
    [k: string]:
        | PropEntry
        | (`=${string}` | `@${string}`)
        | null
        | 'arc'
        | 'area'
        | 'bar'
        | 'base'
        | 'cell'
        | 'circle'
        | 'label'
        | 'line'
        | 'mesh'
        | 'point'
        | 'rect'
        | 'region'
        | 'rule'
        | 'text'
        | 'tick'
        | 'svg:circle'
        | 'svg:line'
        | 'svg:rect'
        | 'svg:text'
        | 'cartesian:line'
        | 'cartesian:area'
        | 'cartesian:rule'
        | 'cartesian:rect'
        | 'cartesian:bar'
        | 'polar:line'
        | 'polar:area'
        | 'polar:arc'
        | 'polar:rule'
        | 'polar:circle'
        | 'polar:text'
        | 'geo:base'
        | 'geo:region'
        | 'geo:circle'
        | 'geo:text'
        | 'geo:mesh'
        | `${string}:${string}`
        | string
        | string[]
        | number
        | boolean
        | {
              [k: string]: PropEntry;
          }
        | InLanguages
        | Value
        | 'diverging'
        | {
              /**
               * The dim of the positions of the stacks, e.g. the start of the class of a bin (lo) of a histogram whose x are the values of the rows; rows without a value of it are not stacked.
               */
              by: string;
              /**
               * The rows which are stacked, as `stack` itself (true by default).
               */
              rows?: boolean | 'diverging' | `=${string}` | `@${string}` | Conditions;
          }
        | Conditions
        | 'horizontal'
        | 'vertical'
        | 'start'
        | 'end'
        | 'top'
        | 'bottom'
        | 'center'
        | 'top-start'
        | 'top-end'
        | 'bottom-start'
        | 'bottom-end'
        | 'inside'
        | 'linear'
        | 'monotoneX'
        | 'natural'
        | 'catmullRom'
        | 'basis'
        | 'step'
        | 'stepBefore'
        | 'stepAfter'
        | 'linearClosed'
        | 'catmullRomClosed'
        | 'basisClosed'
        | 'round'
        | {
              [k: string]: unknown;
          }[]
        | {
              /**
               * The format, by default the one of the extension of the url.
               */
              type?: 'csv' | 'tsv' | 'json' | 'parquet';
              /**
               * The decimal separator of the numbers of CSV and TSV, e.g. ",", by default the other one of "." and "," than `thousands`, else "," of CSV of semicolons and "." of others.
               */
              decimal?: string;
              /**
               * The separator of thousands of the numbers of CSV and TSV, e.g. "." of 1.234,5 (the decimal is a comma), "," of 1,234.5, "'" or " "; numbers of groups of three digits.
               */
              thousands?: string;
          }
        | 'csv'
        | 'tsv'
        | 'json'
        | 'parquet'
        | 'first'
        | 'last'
        | {
              min?: string;
              max?: string;
          }
        | 'x'
        | 'y'
        | 'rows'
        | {
              /**
               * The dim of the values, e.g. the population.
               */
              by: string;
              descending?: boolean;
          }
        | 'below'
        | 'above'
        | {
              [k: string]: unknown;
          }
        | 'pole'
        | 'centroid'
        | {
              /**
               * The id of the area mark (cartesian or polar), its bands are the ones of the same categories.
               */
              in: string;
              /**
               * A value of x (of the angle of polar charts) the labels are near of the places of the same room, by default the middle of the positions of their rows.
               */
              near?: {
                  [k: string]: unknown;
              };
              /**
               * The pixels around a text inside its band, besides the halo.
               */
              padding?: number;
          }
        | 'open'
        | 'all'
        | 'inner'
        | 'outer'
        | {
              /**
               * The text of the label, a template of the globals.
               */
              text?: string | InLanguages;
              /**
               * Cartesian charts: the label inside the plot area (default: at the top of a vertical rule beside it, at the right end of a horizontal rule above it, at the top left corner of a rect) or outside of it: above the plot area, centered, of a rule or a rect of values of x (e.g. boundary lines with their labels above the plot), right of it, in the middle, of one of y; the margins grow to fit it.
               */
              position?: 'inside' | 'outside';
          }
        | {
              mode?: 'group' | 'row';
              [k: string]: PropEntry | 'group' | 'row' | undefined;
          }
        | Props1
        | undefined;
}
/**
 * Svg attributes (and text), values, references "@name", expressions or nested props, e.g. d of a path.
 */
export interface Props1 {
    [k: string]: PropEntry;
}
/**
 * A panel, a plot of its own marks in a cell of the grid of the panels (below the one before by default), sharing x with the panels of its column and y with the ones of its row.
 */
export interface Panel {
    /**
     * The name of the panel, panel-<index> by default (@facet:row of its facets), the panels of a parent are merged by their ids, as the marks.
     */
    id?: string;
    /**
     * The title of the panel, above it of panels in columns and of maps, else the header of its row: above it too of panels in one column, right of the row of ones with columns of facets (see `rowHeaders` of the facets), a template of the globals; none by default.
     */
    title?: string | InLanguages;
    /**
     * The row of the panel, from 0 at the top; the index of the panel by default.
     */
    row?: number;
    /**
     * The column of the panel, from 0 at the left; 0 by default, a cell without a panel is empty.
     */
    col?: number;
    /**
     * Draws the panel over the one before it in the list, in this corner of its plot area or at a place of its left upper corner, [x, y] in shares of the plot area (e.g. [0.2, 0]), instead of in a cell of its own, e.g. a zoom of a city in the empty corner of a map; its `width` and `height` are the shares of that plot area then, 0.4 by default.
     */
    inset?: [number, number] | ('top-left' | 'top-right' | 'bottom-left' | 'bottom-right');
    /**
     * The share of the row of the panel of the height of the plots, a weight, 1 by default: the height of the chart less the margins of the rows is split by the weights, e.g. 2 of a row twice as high as one of 1.
     */
    height?: number | `=${string}` | `@${string}`;
    /**
     * The share of the column of the panel of the width of the plots, a weight; 1 by default, as height.
     */
    width?: number | `=${string}` | `@${string}`;
    /**
     * The coordinate system of the panel, the one of the chart by default, e.g. "geo" of a map (of the geo of the chart) beside a plot; the marks of the top level are drawn in the panels of the one of the chart.
     */
    coord?: 'cartesian' | 'geo';
    /**
     * A mark or a list of marks drawn only in this panel; the vertical value dim of the panel is the dim of y of its first mark with one, of a panel of its row or y, the horizontal one the dim of x of one, of a panel of its column or x; the marks without y or x are on them too.
     */
    marks?: Mark[] | Mark;
    /**
     * The rows of the panel, an expression of the row or the values of dims, see filter of the definition; all rows by default.
     */
    filter?: boolean | string | Conditions;
    /**
     * Maps: the projection and the fit of the panel instead of the ones of geo of the chart, e.g. a zoom of a part of the map: "fit": "data" and a filter of the panel.
     */
    geo?: {
        /**
         * A d3 projection (type, mercator by default) and its parameters, e.g. rotate, center or parallels, the one of geo of the chart by default.
         */
        projection?: {
            type?:
                | `=${string}`
                | `@${string}`
                | (
                      | 'albers'
                      | 'albersUsa'
                      | 'azimuthalEqualArea'
                      | 'azimuthalEquidistant'
                      | 'conicConformal'
                      | 'conicEqualArea'
                      | 'conicEquidistant'
                      | 'equalEarth'
                      | 'equirectangular'
                      | 'gnomonic'
                      | 'identity'
                      | 'mercator'
                      | 'naturalEarth1'
                      | 'orthographic'
                      | 'stereographic'
                      | 'transverseMercator'
                  );
            [k: string]: unknown;
        };
        /**
         * The features the projection is fitted to, all (default), the ones with data (the rows of the filter of the panel) or a list of keys.
         */
        fit?: (`=${string}` | `@${string}` | ('all' | 'data')) | Key[];
    };
    /**
     * Maps: a rectangle around the features of the fit of the panel in the other panels, e.g. the part of the map of a zoom, true or its svg attributes, e.g. { "stroke": "#C00" }.
     */
    frame?:
        | boolean
        | {
              [k: string]: unknown;
          };
}
/**
 * A plot per category of a dim, or a grid of two dims.
 */
export interface Facets {
    /**
     * The dim of the facets, or the dims of the rows and the columns of a grid.
     */
    by?:
        | string
        | {
              /**
               * The dim of the rows of a grid, its categories are the rows (their names the headers beside them).
               */
              rows?: string;
              /**
               * The dim of the columns of a grid, its categories are the columns (their names the headers above them).
               */
              cols?: string;
          };
    /**
     * The number of the columns of the facets of `by`, at least 1, 1 by default, e.g. steps of totalWidth; with `minWidth` the most columns.
     */
    cols?: number | `=${string}` | `@${string}`;
    /**
     * The least width of a facet of `by` in pixels (its plot area with its axes): with less room fewer columns, `cols` is then the most (without `cols` as many as fit), e.g. 280 for 2 columns in print and 1 in a narrow pane. Not of a grid, its columns are the categories of a dim.
     */
    minWidth?: number | `=${string}` | `@${string}`;
    /**
     * The headers of the rows of a grid, e.g. the titles of panels below each other: "top" is a line above each row, the default of a single column; "right" vertical right of them, the default of several columns; "left" horizontal, in a column of the width of the longest one; or { "side": "left", "vertical": true }, e.g. as a title of an axis.
     */
    rowHeaders?:
        | (`=${string}` | `@${string}` | ('left' | 'right' | 'top'))
        | {
              /**
               * Left or right of the rows (right by default), or above them (top).
               */
              side?: 'left' | 'right' | 'top';
              /**
               * Vertical text (upwards at the left, downwards at the right), by default at the right; horizontal text is in a column of the width of the longest header.
               */
              vertical?: boolean;
          };
    /**
     * The titles of the axes in every facet (all) or only at the outer ones (outer): of the bottom axis in the bottom row, of the left one in the first column, of the right one in the last column, of the top one in the first row; all by default, outer of panels (`panels`).
     */
    axisTitles?: `=${string}` | `@${string}` | ('all' | 'outer');
    /**
     * The titles of the facets (.vis-facet-title).
     */
    title?: {
        props?: Props2;
    };
    /**
     * The scales of the facets, own (default), shared, the dims which share their scale, of a grid an object of the dims and shared, row or col, or an expression of a global.
     */
    scales?:
        | (`=${string}` | `@${string}` | ('own' | 'shared'))
        | string[]
        | {
              [k: string]: 'shared' | 'row' | 'col';
          }
        | `=${string}`
        | `@${string}`;
}
/**
 * Svg attributes (and text), values, references "@name", expressions or nested props, e.g. d of a path.
 */
export interface Props2 {
    [k: string]: PropEntry;
}
/**
 * The geometry of a map (coord geo), the rows are joined to its features.
 */
export interface Geo {
    /**
     * Url of GeoJSON or TopoJSON, relative to the definition, or the GeoJSON or TopoJSON itself.
     */
    data?:
        | string
        | {
              [k: string]: unknown;
          };
    /**
     * The object of TopoJSON, the first one by default.
     */
    object?: string;
    /**
     * The key of the features, id (default) or a property, e.g. NUTS_ID.
     */
    key?: string;
    /**
     * The property of the names of the features, name by default.
     */
    name?: string;
    /**
     * The dim whose values are the keys of the features.
     */
    join?: string;
    /**
     * Only the features of these keys, e.g. the countries of the EU.
     */
    include?: Key[];
    /**
     * The features of these keys are not drawn at all, e.g. ["RU", "BY"].
     */
    exclude?: Key[];
    /**
     * A d3 projection (type, mercator by default) and its parameters, e.g. rotate, center or parallels.
     */
    projection?: {
        type?:
            | `=${string}`
            | `@${string}`
            | (
                  | 'albers'
                  | 'albersUsa'
                  | 'azimuthalEqualArea'
                  | 'azimuthalEquidistant'
                  | 'conicConformal'
                  | 'conicEqualArea'
                  | 'conicEquidistant'
                  | 'equalEarth'
                  | 'equirectangular'
                  | 'gnomonic'
                  | 'identity'
                  | 'mercator'
                  | 'naturalEarth1'
                  | 'orthographic'
                  | 'stereographic'
                  | 'transverseMercator'
              );
        [k: string]: unknown;
    };
    /**
     * The features the projection is fitted to, all (default), the ones with data or a list of keys.
     */
    fit?: (`=${string}` | `@${string}` | ('all' | 'data')) | Key[];
    /**
     * The reader can zoom into the map: buttons, a double click, two fingers, the wheel with ctrl, the keys + - 0, and move it; true up to 20 times, or the largest factor, e.g. 8. Not of panels with a projection or a fit of their own.
     */
    zoom?: boolean | number;
}
