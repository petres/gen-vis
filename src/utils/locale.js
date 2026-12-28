export { getLocale, loadLocale, checkLocale, localeNames, hasLocale };

import * as d3 from "@/utils/d3";
import { lazy } from "@/utils/lazy";
import { localeBase } from "@/schema/defaults";
import { fail } from "@/utils/messages";

// d3 locale definitions, see d3.formatLocale and d3.timeFormatLocale
const locales = {
    'de': {
        number: {
            decimal: ',',
            thousands: '.',
            grouping: [3],
            currency: ['', ' €'],
        },
        time: {
            dateTime: "%A, der %e. %B %Y, %X",
            date: "%d.%m.%Y",
            time: "%H:%M:%S",
            periods: ["AM", "PM"],
            days: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
            shortDays: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
            months: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
            shortMonths: ["Jan", "Feb", "Mrz", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"]
        },
        timeTicks: {
            millisecond: ".%L", second: ":%S", minute: "%H:%M", hour: "%H:%M",
            day: "%a %d", week: "%d. %b", month: "%B", year: "%Y",
        },
        // the titles of the buttons of the footer (of the table the one to
        // show it and the one while it is shown, `more` the note of the rows
        // not drawn), the kind of the facets
        // with a hover and the description of their keys, of screen readers
        texts: {
            download: 'Als PNG speichern',
            copy: 'Als PNG in die Zwischenablage kopieren',
            copied: 'Kopiert',
            csv: 'Die Daten als CSV speichern',
            svg: 'Als SVG speichern',
            table: 'Als Tabelle zeigen',
            showChart: 'Als Diagramm zeigen',
            more: '… und {n} weitere Zeilen',
            chart: 'Diagramm',
            total: 'Gesamt',
            zoomIn: 'Vergrößern',
            zoomOut: 'Verkleinern',
            zoomReset: 'Ganze Karte zeigen',
            keys: 'Die Pfeiltasten zeigen die Werte der Positionen und Zeilen, die Eingabetaste wählt sie aus, Escape schließt sie.',
            zoomKeys: 'Plus und Minus vergrößern und verkleinern die Karte, 0 zeigt die ganze.',
        },
    },
    'en': {
        number: {
            decimal: '.',
            thousands: ',',
            grouping: [3],
            currency: ['$', ''],
        },
        time: {
            dateTime: "%x, %X",
            date: "%-m/%-d/%Y",
            time: "%-I:%M:%S %p",
            periods: ["AM", "PM"],
            days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
            shortDays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
            months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
            shortMonths: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        },
        timeTicks: {
            millisecond: ".%L", second: ":%S", minute: "%I:%M", hour: "%I %p",
            day: "%a %d", week: "%b %d", month: "%B", year: "%Y",
        },
        texts: {
            download: 'Save as PNG',
            copy: 'Copy as PNG to the clipboard',
            copied: 'Copied',
            csv: 'Save the data as CSV',
            svg: 'Save as SVG',
            table: 'Show as table',
            showChart: 'Show chart',
            more: '… and {n} more rows',
            chart: 'chart',
            total: 'Total',
            zoomIn: 'Zoom in',
            zoomOut: 'Zoom out',
            zoomReset: 'Show the whole map',
            keys: 'The arrow keys show the values of the positions and rows, enter selects them, escape hides them.',
            zoomKeys: 'Plus and minus zoom the map in and out, 0 shows all of it.',
        },
    },
}

const localeNames = Object.keys(locales);

const timeIntervals = {
    time: [d3.timeSecond, d3.timeMinute, d3.timeHour, d3.timeDay, d3.timeWeek, d3.timeMonth, d3.timeYear],
    utc: [d3.utcSecond, d3.utcMinute, d3.utcHour, d3.utcDay, d3.utcWeek, d3.utcMonth, d3.utcYear],
};

// the default tick format of d3 time scales, the formats depend on the interval of the date
const timeTickFormat = (format, formats, intervals) => {
    const f = Object.fromEntries(Object.entries(formats).map(([k, v]) => [k, format(v)]));
    const [second, minute, hour, day, week, month, year] = intervals;
    return date => (
        second(date) < date ? f.millisecond
        : minute(date) < date ? f.second
        : hour(date) < date ? f.minute
        : day(date) < date ? f.hour
        : month(date) < date ? (week(date) < date ? f.day : f.week)
        : year(date) < date ? f.month
        : f.year
    )(date);
};

// the definitions of the languages of Intl which are loaded, see loadLocale
const intlLocales = new Map();
let intl = null;

// an error if a tag is neither a built-in locale nor a language of Intl
const checkLocale = tag => {
    if (Object.hasOwn(locales, tag))
        return;
    let supported = [];
    try {
        supported = Intl.NumberFormat.supportedLocalesOf(tag);
    } catch {
        // an invalid tag
    }
    if (supported.length == 0)
        throw fail('locale', 'locale', tag, localeNames);
};

// a locale which can be used: a built-in one or a loaded one of Intl, e.g.
// a language of the texts as the locale, see applyResolved of utils/def.js
const hasLocale = tag => typeof tag == 'string' && (Object.hasOwn(locales, tag) || intlLocales.has(tag));

// the tag of the base of a locale, see getLocale
const baseOf = locale => (typeof locale == 'string' ? locale : locale?.base) ?? localeBase;

// the definitions of a language of Intl, loaded with the first one
const loadLocale = async (locale = localeBase) => {
    const tag = baseOf(locale);
    checkLocale(tag);
    if (Object.hasOwn(locales, tag) || intlLocales.has(tag))
        return;
    intl ??= await lazy.intl();
    intlLocales.set(tag, intl.intlLocale(tag, locales));
};

// the definitions of a locale, a built-in one or the one of Intl
const localeOf = tag => {
    checkLocale(tag);
    if (Object.hasOwn(locales, tag))
        return locales[tag];
    if (!intlLocales.has(tag))
        throw new Error(`The locale '${tag}' is not loaded, see loadLocale`);
    return intlLocales.get(tag);
};

/**
 * The formatters of a locale, `locale` is the name of a built-in locale (de
 * or en), a language tag of Intl (e.g. "fr" or "de-CH", loaded before, see
 * loadLocale) or an object with the `base` locale (`en` by default) and
 * `number`, `time`, `timeTicks` and `texts` parts which are merged into it.
 */
// the half of the year of a date in time formats, `%K` (1 or 2, d3 has
// `%q` of the quarter), local or in UTC
const withHalves = time => {
    const half = (make, utc) => spec => {
        if (typeof spec != 'string' || !spec.includes('%K'))
            return make(spec);
        const f = make(spec.replaceAll('%K', '\u0000'));
        return d => {
            const date = d instanceof Date ? d : new Date(d);
            return f(date).replaceAll('\u0000', String((utc ? date.getUTCMonth() : date.getMonth()) < 6 ? 1 : 2));
        };
    };
    return { ...time, format: half(time.format, false), utcFormat: half(time.utcFormat, true) };
};

// the formats of the values of dates of periods (`interval` of a dim),
// e.g. of the hover of half years, and the name of the period of an interval
const periodFormats = { minute: '%x %H:%M', hour: '%x %H:%M', month: '%b %Y', quarter: 'Q%q %Y', half: 'H%K %Y', year: '%Y' };
const periodName = interval => typeof interval == 'string' ? /^\s*(?:1\s*)?([a-z]+?)s?\s*$/.exec(interval)?.[1] : undefined;

const getLocale = (locale = localeBase) => {
    const custom = typeof locale == 'string' ? { base: locale } : (locale ?? {});
    const base = localeOf(baseOf(locale));
    const number = d3.formatLocale({ ...base.number, ...custom.number });
    const time = withHalves(d3.timeFormatLocale({ ...base.time, ...custom.time }));
    const timeTicks = { ...base.timeTicks, ...custom.timeTicks };
    return {
        number,
        time,
        texts: { ...base.texts, ...custom.texts },
        // the default format of the ticks of an axis without format, as the
        // one of d3 but in the locale, null for other scales
        tickFormat(scale, type, count = 10) {
            // whole numbers of whole numbers (see makeScale), thousands
            // separators if the domain reaches 10 000, as the valueFormat,
            // so years are e.g. 2024; of symlog scales too (their ticks
            // are the ones of a linear scale)
            if (['linear', 'pow', 'sqrt', 'symlog'].includes(type)) {
                const [d0, d1] = scale.domain();
                // (not of ticks between them, e.g. of a domain within two whole numbers)
                const whole = scale.integers && scale.ticks(count).every(Number.isInteger);
                // (the value of a domain of one as it is, up to 7 digits, e.g. 2.5, which has no step)
                if (d0 === d1 && Number.isFinite(d0) && !Number.isInteger(d0))
                    return number.format(`${Math.abs(d0) >= 10000 ? ',' : ''}.${Math.min(20, Math.max(0, 6 - Math.floor(Math.log10(Math.abs(d0)))))}~f`);
                const precision = whole ? 0 : d3.precisionFixed(d3.tickStep(d0, d1, count));
                const grouping = Math.max(Math.abs(d0), Math.abs(d1)) >= 10000 ? ',' : '';
                return number.format(`${grouping}.${Number.isFinite(precision) ? precision : 0}f`);
            }
            // of log scales the labels d3 thins (the ones of 1 to `count`
            // times a power), the values as they are in the locale (not of
            // SI prefixes, e.g. 10m of 0.01), thousands separators as above
            if (type == 'log' && scale.tickFormat) {
                const [d0, d1] = scale.domain();
                const all = number.format(Math.max(Math.abs(d0), Math.abs(d1)) >= 10000 ? ',' : '');
                const format = scale.tickFormat(count, all);
                // (within a decade, e.g. 23 to 53, one or none is left: all of
                // them, the ones which overlap are left out, see shownLabels)
                return scale.ticks(count).filter(v => format(v)).length < 2 ? all : format;
            }
            // (the ticks of periods of weeks are the starts of the weeks,
            // e.g. Mondays of data from Mondays, of the format of a week)
            const weeks = intervals => scale.period?.unit == 'week' ? intervals.map((f, i) => i == 4 ? d => d : f) : intervals;
            if (type == 'time')
                return timeTickFormat(time.format, timeTicks, weeks(timeIntervals.time));
            if (type == 'utc')
                return timeTickFormat(time.utcFormat, timeTicks, weeks(timeIntervals.utc));
            return null;
        },
        // the default format of the values of the hover and of labels: dates
        // as the date of the locale (and the time of dates of times of the
        // day, see makeScale), numbers with its decimal mark and up to
        // 6 decimals without trailing zeros, with thousands separators if the
        // domain of the scale reaches 10 000, so years are e.g. 2024, other
        // values as they are; whether dates have times reads all of them
        // (see makeScale), so at the first value, not when the format is
        // made, e.g. by the hover at every draw
        valueFormat(dim, scale) {
            if (dim.type == 'date') {
                const format = dim.scale?.type == 'utc' ? time.utcFormat : time.format;
                const period = periodFormats[periodName(dim.interval)];
                if (period || !scale?.times)
                    return format(period ?? '%x');
                let f = null;
                return v => (f ??= format(scale.times() ? periodFormats.minute : '%x'))(v);
            }
            if (dim.type != 'numeric')
                return v => v;
            const plain = number.format('.6~f');
            const grouped = number.format(',.6~f');
            const domain = (scale?.domain?.() ?? []).filter(Number.isFinite);
            if (domain.length > 0)
                return d3.max(domain, Math.abs) >= 1e4 ? grouped : plain;
            return v => (Math.abs(v) >= 1e4 ? grouped : plain)(v);
        },
    };
};
