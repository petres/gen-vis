// the first charts of the gallery: each in the look of a page of its own, a
// definition and the css beside it; the texts of the files are shown in the
// editors as they are, the urls of their data are relative to the page
import fuelDef from './fuel-prices.json?raw';
import fuelCss from './fuel-prices.css?raw';
import temperatureDef from './temperature.json?raw';
import temperatureCss from './temperature.css?raw';
import earthquakesDef from './earthquakes.json?raw';
import earthquakesCss from './earthquakes.css?raw';

export default [
    {
        id: 'fuel-prices',
        name: 'Two lines in a newspaper',
        look: 'Newspaper',
        theme: 'theme-editorial',
        description: 'Two lines with their names at the ends, a shaded period, a line at €2 and a note. Point at a line and the other one fades.',
        features: ['line', 'text: select last, spread', 'rect, rule and text at values', 'include', 'highlight, others', 'locale'],
        def: fuelDef,
        css: fuelCss,
    },
    {
        id: 'temperature',
        name: 'A year in a circle on a poster',
        look: 'Poster',
        theme: 'theme-poster',
        description: 'Every year since 2019 against the average of 1991–2020. The texts are in English and German in the same definition, the radio buttons switch the language, also of the months and the numbers.',
        features: ['coord: polar', 'line', 'arc and rule with labels', 'texts in two languages', 'language', 'highlight, others'],
        def: temperatureDef,
        css: temperatureCss,
    },
    {
        id: 'earthquakes',
        name: '46,460 earthquakes on a night map',
        look: 'Night map',
        theme: 'theme-night',
        description: 'Every earthquake of magnitude 5 or more since 2000, from a parquet file of half a megabyte. So many points are drawn on a canvas by themselves; the hover still finds each of them. Zoom with the buttons, a double click or two fingers, e.g. into Japan.',
        features: ['point on a canvas', 'data: parquet', 'scale: threshold', 'controls: radio', 'filter of a global', 'geo: zoom'],
        def: earthquakesDef,
        css: earthquakesCss,
    },
];
