export { tickValues, tickFormat, tickCount, labelProps, domainProps, tickMarks, shownLabels, logOrder, dateLevel, axisLabels, axisDefaultsOf };

import * as d3 from "@/utils/d3";
import { formatOf } from "@/utils/def";
import { evaluate, refOf } from "@/utils/expr";
import { bandCenter, centerOf, periodExtent } from "@/utils/scales";
import { convert } from "@/utils/data";
import { textFont, textWidth } from "@/utils/measure";

// fixed values outside of the range of the scale are not drawn, e.g. 10 of a
// log scale from 14, d3 would draw them in the margins, also the ones
// without a position: no category of a band or point scale, 0 of a log scale
const inRange = (scale, v) => {
    const p = scale(v);
    if (typeof p != 'number' || !isFinite(p))
        return false;
    const [a, b] = [...scale.range()].sort((x, y) => x - y);
    return p >= a - 0.5 && p <= b + 0.5;
};

// the least distance of the ticks of a vertical and of a radial axis by default, in pixels
// (labels of 12 pixels)
const minSpacing = 18;

// the number of the ticks of an axis, its `ticks` or one per `tickSpacing`
// pixels of its `length`, e.g. of the width of the plot area, at least 2;
// without them (and without `values`) the ones of d3 (10), of a vertical
// axis of the `scale` fewer if they are less than minSpacing apart, e.g. of
// small facets, whose labels overlapped (labels which overlap are left
// out, see shownLabels); of a log scale, whose ticks between the powers are
// mostly without a label, less than minLogSpacing, then the powers alone (the
// count of d3 is the number of its powers, fewer left only one, e.g. 1 of 0.05 to 45)
const minLogSpacing = 5;
const tickCount = (axis, scope, length, scale) => {
    // null is no number, e.g. of a parent, so the one of tickSpacing
    const ticks = evaluate(axis.ticks, scope) ?? undefined;
    if (ticks === undefined && !axis.tickSpacing && scale?.ticks && axis.values === undefined && ['left', 'right', 'radial'].includes(axis.position)) {
        let count = 10;
        if (scale.base) {
            if ((scale.ticks(count).length - 1)*minLogSpacing <= length)
                return undefined;
            const [a, b] = scale.domain().map(v => Math.log(Math.abs(v))/Math.log(scale.base()));
            const powers = Math.abs(b - a);
            if (scale.ticks(powers).length > 1 && powers*minSpacing <= length)
                return powers;
        }
        while (count > 2 && (scale.ticks(count).length - 1)*minSpacing > length)
            count--;
        return count == 10 ? undefined : count;
    }
    if (ticks !== undefined || !axis.tickSpacing)
        return ticks;
    // (at most one per pixel)
    return Math.max(2, Math.round(length / Math.max(1, evaluate(axis.tickSpacing, scope))));
};

// the values of the ticks of an axis, also of the grid lines, fixed ones are
// converted as the values of the data of the `dim`, e.g. dates of
// "2020-04-01" or the categories as strings, e.g. "2004" of 2004, they can be
// a prop of the names of the facet (`scope`), dates in the time zone of the
// scale, also of the one of another dim (`"scale": { "of": "x" }`) of
// the `dims` of the definition
const tickValues = (axis, scale, ticks, dim, scope = {}, dims) => {
    // a list or a prop, e.g. steps of the width
    const values = axis.values === undefined ? undefined : evaluate(axis.values, scope);
    return Array.isArray(values)
        ? values.map(v => dim ? convert(dim, v, dims) : v).filter(v => v !== null && inRange(scale, v))
        : (scale.ticks ? scale.ticks(ticks) : scale.domain());
};

// the format of the ticks of the axis of a dim, by default as the one of
// d3 but in the locale, of fixed numbers (`values`) the one of the hover
// (as many decimals as they have, e.g. 3500,5), null for the default of d3;
// the categories with a name of their own are labelled by it, as in the
// legend, e.g. "Mon" of the key 1 (`labels.props.text` of the axis comes
// before it)
const tickFormat = (store, name, scale, ticks) => {
    const dim = store.dim(name);
    const format = numberFormat(store, dim, name, scale, ticks);
    const props = dim.categoryProps;
    if (!props || !Object.entries(props).some(([k, p]) => p.name !== undefined && p.name !== null && String(p.name) !== k))
        return format;
    const other = format ?? (scale.tickFormat ? scale.tickFormat(ticks) : d => d);
    return d => {
        const p = Object.hasOwn(props, String(d)) ? props[String(d)] : undefined;
        return p?.name !== undefined && p.name !== null && String(p.name) !== String(d) ? String(p.name) : other(d);
    };
};
const numberFormat = (store, dim, name, scale, ticks) => {
    const format = formatOf(dim, 'axis');
    if (format)
        return store.format(format, name);
    if (dim.axis.values !== undefined && dim.type == 'numeric' && scale.ticks)
        return store.locale.valueFormat(dim, scale);
    return store.locale.tickFormat(scale, dim.scale.type, ticks);
};

/**
 * The props of the labels of the ticks of the axis of the dim `n` as a
 * function of the tick, `axis.labels.props`, e.g. { "font-weight": "@weight",
 * "text": "@short", "max-width": 300 }, of the names of the facet, the values
 * of the first row of the tick (e.g. `@short`), the props of the categories
 * of the tick and of the dims `axis.labels.by` of its row (e.g.
 * `@weight` of a category of a level), null without props, of the axes of
 * all coordinate systems.
 */
const labelProps = (ctx, n, labels) => {
    if (!labels?.props)
        return null;
    const store = ctx.store;
    const categories = [labels.by ?? []].flat().filter(c => store.dim(c)?.categoryProps);
    // the first row of each tick, of the rows read up to the one a tick asks for
    const rows = new Map();
    let read = 0;
    const firstRow = k => {
        while (!rows.has(k) && read < ctx.rows.length) {
            const r = ctx.rows[read++];
            const rk = String(r[n]);
            if (!rows.has(rk))
                rows.set(rk, r);
        }
        return rows.get(k);
    };
    return d => {
        const row = firstRow(String(d)) ?? {};
        const props = Object.assign({}, store.dim(n).categoryProps ? store.prop(n, String(d)) : undefined,
            ...categories.map(c => store.prop(c, String(row[c]))));
        return evaluate(labels.props, { ...ctx.scope, ...row, [n]: d, ...props });
    };
};

// the props of the line of an axis (`axis.line.props`, its class is
// `domain`), e.g. its stroke-opacity, of the names of the facet, null
// without props
const domainProps = (ctx, axis) => axis.line?.props ? evaluate(axis.line.props, ctx.scope) : null;

// the tick marks of an axis (`axis.tickMarks`): false without them, the
// labels stay at their places, otherwise their length (`size`), the part of
// it inside the plot area (`inset`, null of the one of the styles), by
// default the ones of `defaults` (`tickMarks` of the defaults of the axis,
// see utils/defaults.js, none of `hidden` without tick marks of the axis), and their props of the names of the facet (`props`, null
// without), e.g. their stroke
const tickMarks = (ctx, axis, defaults) => axis.tickMarks === false || (axis.tickMarks == null && defaults?.hidden) ? false : {
    size: Number.isFinite(axis.tickMarks?.size) ? axis.tickMarks.size : defaults?.size,
    inset: Number.isFinite(axis.tickMarks?.inset) ? axis.tickMarks.inset : defaults?.inset,
    props: axis.tickMarks?.props ? evaluate(axis.tickMarks.props, ctx.scope) : null,
};

/**
 * The labels of an axis which are shown (true of the index of a label), all
 * of them if the ones next to each other do not overlap: of evenly spaced
 * ticks every n-th one, the smallest n whose labels are apart, e.g. a year
 * per band of a heatmap of 21 years in a narrow chart, the many categories
 * of horizontal bars in a low chart (also months, whose ticks are nearly
 * evenly spaced, so the labels keep their rhythm); of unevenly spaced ones
 * (a log or a symlog scale, compressed at one end) each label which is apart
 * from the ones kept, the ones of `first` (indices, e.g. of the powers of
 * a log scale, by default the first and the last one), then the ones of
 * `keep` (e.g. of the tick of 0), then the others in their order;
 * `positions` are the ones of the labels along the axis (of their ticks),
 * `texts` their texts, empty ones take no place, `font(i)` the one of the
 * label i, measured in it, `height(i)` its font size. Two labels
 * overlap if they are less than `gap` pixels apart along their texts and
 * less than `across` pixels across them (0: their font sizes overlap, lines
 * of labels as close as the lines of a text are apart): of a horizontal axis
 * (`vertical` false) the texts are along the axis, of a vertical one
 * across it (only their heights count), turned by `rotate` (degrees,
 * positive counterclockwise, the labels end at their tick, negative ones
 * start at it, see drawAxis of utils/axis.js), e.g. labels of 90 degrees
 * of a horizontal axis by their heights, of 45 degrees by the distance of
 * their ticks across them (not their boxes, parallel labels of a box
 * which overlaps are apart). `level(i)` is the unit of the label i of a time
 * (see dateLevel), a year above a month above a day.
 */
const shownLabels = (texts, positions, font, { height = () => 12, vertical = false, rotate = 0, gap = texts.length > 2 ? 4 : 1, across = 0, first = null, keep = [], level = null } = {}) => {
    const n = texts.length;
    if (n < 2)
        return texts.map(() => true);
    // the direction of the texts to the one of the axis, its cosine and
    // sine, and the part of a text before its anchor (the middle of
    // unrotated labels of a horizontal axis, the end of the ones of a
    // positive angle, the start of a negative one; of unrotated labels of a
    // vertical axis the texts are across it, their anchor counts not)
    const angle = rotate*Math.PI/180;
    const [cos, sin] = vertical ? [-Math.sin(angle), Math.cos(angle)] : [Math.cos(angle), -Math.sin(angle)];
    const before = !rotate ? 0.5 : rotate > 0 ? 1 : 0;
    let sizes = null;
    const size = i => (sizes ??= texts.map((t, j) => t ? [textWidth(t, font(j)), height(j)] : [0, 0]))[i];
    // the labels i and j (after it) of their ticks `d` pixels apart overlap
    const overlap = (i, j, d) => {
        const [wi, hi] = size(i), [wj, hj] = size(j);
        if (Math.abs(d*sin) >= (hi + hj)/2 + across)
            return false;
        // along the texts: the one of j from its anchor `d*cos` after the one of i
        const along = d*cos;
        return along - before*wj < wi*(1 - before) + gap && along + wj*(1 - before) > -before*wi - gap;
    };
    const apart = (i, j) => i < j ? !overlap(i, j, positions[j] - positions[i]) : !overlap(j, i, positions[i] - positions[j]);
    const labelled = texts.map((t, i) => Boolean(t) && Number.isFinite(positions[i]));
    // evenly spaced: the distances of the ticks differ by less than a fifth
    // (months of 28 to 31 days)
    const placed = positions.filter((p, i) => labelled[i]);
    const gaps = placed.slice(1).map((p, i) => Math.abs(p - placed[i]));
    if (gaps.length && Math.max(...gaps) <= 1.2*Math.min(...gaps)) {
        // every n-th of the labels (not of the ticks without one, e.g. the
        // ones of the months between the quarters of `labels.between`)
        const all = texts.map((_, i) => i).filter(i => labelled[i]);
        const fits = (step, from = 0) => {
            for (let j = from + step; j < all.length; j += step)
                if (!apart(all[j - step], all[j]))
                    return false;
            return true;
        };
        let step = 1;
        while (step < all.length && !fits(step))
            step++;
        // of the times of an axis the n-th ones with the most labels of its
        // largest unit, e.g. of the days between the labels "12:00", which
        // alone would not tell the day
        let from = 0;
        if (level && step > 1) {
            const levels = all.map(level);
            const top = Math.max(...levels);
            const tops = start => levels.filter((l, j) => l == top && j % step == start).length;
            for (let start = 1; start < Math.min(step, all.length) && top > Math.min(...levels); start++)
                if (tops(start) > tops(from) && fits(step, start))
                    from = start;
        }
        const shown = new Set(all.filter((_, j) => j % step == from));
        return texts.map((_, i) => shown.has(i) || !labelled[i] && i % step == from);
    }
    const all = texts.map((_, i) => i).filter(i => labelled[i]);
    const kept = [];
    new Set([...first ?? [all[0], all.at(-1)], ...keep, ...all].filter(i => labelled[i])).forEach(i => {
        if (kept.every(j => apart(i, j)))
            kept.push(i);
    });
    const shown = new Set(kept);
    return texts.map((_, i) => shown.has(i));
};

// the ticks of a log scale by their labels which stay first if not all fit
// (their indices): the powers of its base, then of 10 twice and five times
// one, e.g. 1,000, 10,000, 2,000, 5,000, not 700, 4,000 and 20,000; null of others
const logOrder = (scale, values) => {
    if (!scale.base)
        return null;
    const base = scale.base();
    const isPower = v => (p => Math.abs(p - Math.round(p)) < 1e-9)(Math.log(Math.abs(v))/Math.log(base));
    const by = test => values.flatMap((v, i) => test(v) ? [i] : []);
    return [...by(isPower), ...base == 10 ? by(v => isPower(v/2) || isPower(v/5)) : []];
};

// the unit a time starts: 3 a year, 2 a month, 1 a day, 0 none of them
const dateLevel = (date, utc) => {
    const [year, month, day] = utc ? [d3.utcYear, d3.utcMonth, d3.utcDay] : [d3.timeYear, d3.timeMonth, d3.timeDay];
    return +year.floor(date) == +date ? 3 : +month.floor(date) == +date ? 2 : +day.floor(date) == +date ? 1 : 0;
};

/**
 * Whether the cartesian axis of the dim `n` is one of the periods of the
 * dates of bars (`interval`, the dim of the position of a bar, e.g.
 * "@x:scaled" of vertical ones): the periods are bands, as the categories
 * of bars, its labels are in the middle of their period (not at the end of
 * the domain, no period starts there) and it has the defaults of the axes
 * of bands (`bandAxis`, no tick marks); `labels.between` of the axis:
 * false keeps the labels at the starts of the periods (the axis of other
 * marks), true has them in the middle also of other marks, e.g. of lines.
 */
const periodAxis = (store, n) => {
    const m = store.dim(n);
    const i = m?.axis;
    if (!i || m.type != 'date' || m.interval === undefined || !['top', 'bottom', 'left', 'right'].includes(i.position))
        return false;
    if (typeof i.labels?.between == 'boolean')
        return i.labels.between;
    return [store.def.marks ?? []].flat().some(p => p?.type == 'cartesian:bar' && p.props
        && refOf(p.props['x1' in p.props ? 'y' : 'x']) == `${n}:scaled`);
};

/**
 * The unit of the calendar a time format of the labels of an axis names, its
 * finest field: a month of "%b %y", a year of "%Y", a day of "%e. %b"; null of
 * a time of the day ("%H:%M", a point, not a span); undefined of other
 * formats (an expression, a number format, no field of these units, or one
 * of a week, e.g. "KW %V"); quarters of "%q", half years of "%K". The labels of `labels.between` are in the
 * middle of it, see tickSpans and axisLabels.
 */
const formatUnit = (format, utc) => {
    if (typeof format != 'string' || format.startsWith('='))
        return undefined;
    const fields = (format.match(/%[-_0]?[a-zA-Z]/g) ?? []).map(f => f.at(-1));
    if (fields.some(f => 'MSLfpQscX'.includes(f)))
        return null;
    // a field of a unit which is not modelled, e.g. the week of "KW %V %Y",
    // is finer than the year: no unit of these labels
    if (fields.some(f => 'VUWgGuw'.includes(f)))
        return undefined;
    const [hour, day, month, year] = utc ? [d3.utcHour, d3.utcDay, d3.utcMonth, d3.utcYear] : [d3.timeHour, d3.timeDay, d3.timeMonth, d3.timeYear];
    const units = { H: hour, I: hour, d: day, e: day, a: day, A: day, j: day, b: month, B: month, m: month, q: monthsOf(month, utc, 3), K: monthsOf(month, utc, 6), Y: year, y: year };
    const finest = [...'HIdeaAjbBmqKYy'].find(f => fields.includes(f));
    return finest ? units[finest] : undefined;
};

// the parts of a year of `n` months as an interval of d3 of the months
// `month` (its floor, offset, count and range; d3 has none of them), e.g.
// quarters (3) and half years (6)
const monthsOf = (month, utc, n) => {
    const of = d => utc ? d.getUTCMonth() : d.getMonth();
    const floor = d => {
        const m = month.floor(d);
        return month.offset(m, -(of(m) % n));
    };
    return {
        floor,
        offset: (d, k) => month.offset(d, n*k),
        count: (a, b) => Math.floor(month.count(floor(a), b)/n),
        range: (a, b) => month.range(a, b).filter(d => of(d) % n == 0),
    };
};

/**
 * The spans of the labels of a continuous axis of dates of `"labels":
 * {"between": true}` (no periods, e.g. of daily lines with monthly ticks), of
 * ticks of a unit of the calendar (a year, a month, a week, a day, an hour;
 * the one the format of the labels names, see formatUnit, else the one of the
 * ticks): the label of a tick is in the middle of its unit, e.g. "Jan" of
 * January, between its tick and the next one; "Jan 19" of yearly ticks in
 * January, not in the middle of the year. Of ticks of several units (of d3, e.g. of
 * every third month of a narrow chart, or fixed `values` of every fifth year)
 * every unit has a tick mark and the ticks of before keep their labels, each
 * in the middle of its unit ("Jan", "Apr", "Jul", "Okt" in their months, the
 * grid lines stay at them); not if the ticks of the units would be closer
 * than 4 pixels, then a label names its tick and stays there. The ticks
 * (`values`), of each the next one (`next`, a map of the time of a tick, of
 * the last one the one after it) and the ones of before (`major`, the grid);
 * null of other axes.
 */
const tickSpans = (store, n, s, values, count) => {
    const m = store.dim(n);
    if (s.period || s.step || !s.ticks || m.type != 'date' || m.axis.labels?.between !== true || !values.length)
        return null;
    const [lo, hi] = d3.extent(s.domain(), Number);
    const named = formatUnit(formatOf(m, 'axis'), m.scale?.type == 'utc');
    if (named === null)
        return null;
    let sorted = [...values].sort((a, b) => a - b);
    // ticks finer than the unit the labels name (monthly ticks of "Q%q"):
    // the ticks of its units
    const finer = named && !sorted.every(v => +named.floor(v) == +v);
    if (finer)
        sorted = named.range(new Date(lo), new Date(hi + 1));
    if (!sorted.length)
        return null;
    const last = sorted.at(-1);
    const interval = m.axis.values === undefined && !finer ? (m.scale?.type == 'utc' ? d3.utcTickInterval : d3.timeTickInterval)(lo, hi, count ?? 10) : null;
    // the tick after the last one: of d3 the next one of its interval (of
    // fixed values none, a single one is of one unit)
    const after = interval ? +interval.ceil(new Date(+last + 1)) : NaN;
    const second = sorted.length > 1 ? +sorted[1] : after;
    // the unit of the calendar, the first one the ticks start (the largest)
    // and step by `k` of
    const units = named ? [named] : m.scale?.type == 'utc' ? [d3.utcYear, d3.utcMonth, d3.utcWeek, d3.utcDay, d3.utcHour] : [d3.timeYear, d3.timeMonth, d3.timeWeek, d3.timeDay, d3.timeHour];
    let unit, k;
    for (const u of units) {
        k = Number.isNaN(second) ? 1 : u.count(sorted[0], new Date(second));
        if (k >= 1 && sorted.every(v => +u.floor(v) == +v)
            && sorted.slice(1).every((v, j) => +u.offset(sorted[j], k) == +v)
            && (Number.isNaN(after) || +u.offset(last, k) == after)) {
            unit = u;
            break;
        }
    }
    if (!unit)
        return null;
    const ticks = k > 1 ? unit.range(new Date(lo), new Date(hi + 1)) : sorted;
    if (k > 1) {
        const all = new Set(ticks.map(Number));
        const gaps = ticks.slice(1).map((v, j) => Math.abs(s(v) - s(ticks[j])));
        if (!gaps.length || Math.min(...gaps) < 4 || sorted.some(v => !all.has(+v)))
            return null;
    }
    // a tick mark at the end of the last unit if the domain ends in it and
    // covers nine tenths of it (December up to the 31st), without a label
    const tail = ticks.at(-1), tailEnd = +unit.offset(tail, 1);
    const closing = tailEnd > hi && (hi - tail)/(tailEnd - tail) >= 0.9 ? new Date(hi) : null;
    const next = new Map(ticks.map(v => [+v, unit.offset(v, 1)]));
    if (closing)
        next.set(+closing, closing);
    return { values: closing ? [...ticks, closing] : ticks, next, major: k > 1 ? sorted : null, closing };
};

// the defaults of the axis of the dim `n` (see axisDefaults of
// utils/defaults.js): of its position and the type of its scale, of the
// periods of bars also the ones of bands, see periodAxis
const axisDefaultsOf = (store, n) => {
    const m = store.dim(n);
    return store.axisDefaults(m.axis.position, periodAxis(store, n) ? [m.scale?.type, 'band'] : m.scale?.type);
};

/**
 * The ticks of the axis of the dim `n` of a facet (`ctx`: the store, its
 * scales, scope and rows, its place in a grid), of the axes (see axes of
 * coords/cartesian.js) and of the margins measured of them (see autoMargins
 * of utils/margins.js): their `values`, the texts of the labels
 * (`format(value)`, the texts of the props of the labels, of a shared scale
 * empty ones at inner facets, `hidden`), the props of the labels (`labelsOf`,
 * see labelProps), their angle (`rotate`, of the names of the facet), the
 * `padding`, the tick marks (`marks`, see tickMarks) and the defaults of
 * the axis (`defaults`, see utils/defaults.js), the size and the inset of
 * the tick marks of the defaults (`markSize`, `markInset`) and the inset of
 * the styles of the page (`styleInset`), see markExtent of utils/axis.js;
 * the place of the label of a value along the axis (`along(value)`, of a
 * band its center) and the offset of the label from its tick (`shift`, of
 * the periods of bars half of the period of the tick, of a continuous axis
 * of dates of `labels.between` half of the span to the next tick, null of
 * other axes), see periodAxis and tickSpans.
 */
const axisLabels = (ctx, n) => {
    const store = ctx.store;
    const m = store.dim(n);
    const i = m.axis;
    const s = ctx.scales[n];
    const range = s.range();
    const ticks = tickCount(i, ctx.scope, Math.abs(range[range.length - 1] - range[0]), s);
    // of the periods of bars the ones whose period is in the domain, not its end
    const between = Boolean(s.period) && periodAxis(store, n);
    const end = Math.max(...s.domain().map(Number));
    const ticked = tickValues(i, s, ticks, m, ctx.scope, store.def.dims).filter(v => !between || +s.period.offset(v) <= end);
    // of a continuous axis of dates the labels in the middle of the units of
    // their ticks, also ticks of the units between them, see tickSpans
    const spans = tickSpans(store, n, s, ticked, ticks);
    // of the periods of bars a coarser unit the labels name (years of "%Y"
    // of half years): a tick at the start of each unit (also of ticks of
    // every period, whose labels would repeat), its label in the middle of
    // the unit, the tick marks at the boundaries of the units, see formatUnit
    const named = between ? formatUnit(formatOf(m, 'axis'), m.scale?.type == 'utc') : undefined;
    const first = ticked.length ? named?.floor(ticked[0]) : null;
    const unitOf = first && +named.offset(first, 1) > +s.period.offset(first) ? named : null;
    const start = Math.min(...s.domain().map(Number));
    // (a unit the domain starts in has its tick at the start, its label in the middle of its part, if it fits)
    const partial = unitOf && +unitOf.floor(new Date(start)) < start ? new Date(start) : null;
    let values = spans ? spans.values
        : unitOf && !ticked.every(v => +unitOf.floor(v) == +v) ? [...partial ? [partial] : [], ...unitOf.range(new Date(start), new Date(end))]
        : ticked;
    const unitEnd = v => Math.min(+unitOf.offset(unitOf.floor(v), 1), end);
    // a tick mark at the end of the last unit (of a domain up to its end), without a label, see tickSpans
    const closing = spans?.closing ?? (unitOf && values.length && +unitOf.offset(values.at(-1), 1) == end ? new Date(end) : null);
    if (closing && !spans)
        values = [...values, closing];
    // the end of the span of a tick in the domain, the part of it in the domain
    const spanEnd = v => Math.min(+spans.next.get(+v), end);
    const covered = v => (spanEnd(v) - v)/(spans.next.get(+v) - v);
    // the format of the labels, the one of d3 of the scale without one of the locale
    let format = tickFormat(store, n, s, ticks) || (s.tickFormat ? s.tickFormat(ticks) : d => d);
    // the props of the labels, e.g. their texts, see labelProps
    const labelsOf = labelProps(ctx, n, i.labels);
    if (labelsOf && 'text' in i.labels.props)
        format = d => {
            const text = labelsOf(d).text;
            return text === null || text === undefined ? '' : String(text);
        };
    const rotate = Number(evaluate(i.rotate, ctx.scope)) || 0;
    // the labels only of the ticks of before (not of the units between them);
    // the label of a span the domain covers by less than nine tenths (e.g.
    // the year of data up to its November) in the middle of the part in the
    // domain, if it fits there: the part of the text after its anchor, of
    // an unrotated label half of its width, of one of a negative angle (it
    // starts at its anchor, see drawAxis of utils/axis.js) its extent along
    // the axis (measured as the labels of the axis); one of a positive angle
    // ends at its anchor, it is shown (e.g. "Okt 26" of data up to October),
    // see tickSpans
    // the label `t` of a tick `d` in the middle of the part of its span up to `to`, if it fits there
    const angle = rotate*Math.PI/180;
    const fits = (d, t, to) => {
        const props = labelsOf?.(d);
        const height = (size => size > 0 ? size : 12)(parseFloat(props?.['font-size']));
        const width = textWidth(String(t), textFont(props, 12, ctx.env?.fontFamily));
        const after = !rotate ? width/2 : rotate > 0 ? 0 : height/2*Math.abs(Math.sin(angle)) + width*Math.cos(angle);
        return Math.abs(s(to) - s(d))/2 >= after + 1;
    };
    if (spans) {
        const shown = format;
        const major = spans.major && new Set(spans.major.map(Number));
        format = d => {
            if (major && !major.has(+d))
                return '';
            const t = shown(d);
            if (t === null || t === undefined || t === '' || covered(d) >= 0.9)
                return t;
            return fits(d, t, spanEnd(d)) ? t : '';
        };
    }
    if (partial && !spans) {
        const shown = format;
        format = d => {
            const t = shown(d);
            return +d != +partial || t === null || t === undefined || t === '' || fits(d, t, unitEnd(d)) ? t : '';
        };
    }
    if (closing) {
        const shown = format;
        format = d => +d == +closing ? '' : shown(d);
    }
    // the labels of a scale of the row (or the column) of a grid, or of
    // all facets, only at the outer facets, e.g. of y at the left column
    const across = ['left', 'right'].includes(i.position) ? 'row' : 'col';
    const hidden = Boolean(ctx.cell && ['all', across, across == 'row' && 'part'].includes(ctx.sharing?.[n]) && ctx.outer?.[i.position] === false);
    const defaults = axisDefaultsOf(store, n);
    return {
        values,
        // the grid lines at the ticks of before, not the ones of the units between them
        gridValues: (spans?.major ?? values).filter(v => !closing || +v != +closing),
        along: unitOf ? v => (s(v) + s(unitEnd(v)))/2 : between ? v => centerOf(s, v) : spans ? v => (s(v) + s(spanEnd(v)))/2 : v => s(v) + bandCenter(s),
        shift: unitOf ? v => (s(unitEnd(v)) - s(v))/2 : between ? v => periodExtent(s, v)/2 : spans ? v => (s(spanEnd(v)) - s(v))/2 : null,
        format: hidden ? () => '' : format,
        hidden,
        labelsOf,
        rotate,
        padding: i.padding ?? defaults.padding,
        marks: tickMarks(ctx, i, defaults.tickMarks),
        markSize: defaults.tickMarks?.size,
        markInset: defaults.tickMarks?.inset,
        styleInset: ctx.env?.tickInset ?? null,
        defaults,
    };
};
