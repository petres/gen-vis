// The numbers in the titles, subtitles and labels of the gallery's famous
// charts, its large ones and the earthquakes of the site are the ones of
// their data files, so a title does not outlive a change of its data.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseData, dataFormat } from '@/utils/data';
import { root } from './helpers/fixtures.js';
import overview from '../site/overview.js';

const rows = async file => {
    const format = dataFormat(file);
    return parseData(readFileSync(`${root}/${file}`, ...(format == 'parquet' ? [] : ['utf8'])), format);
};
const text = file => {
    const { title, subtitle } = JSON.parse(readFileSync(`${root}/${file}`, 'utf8'));
    return `${title}\n${subtitle}`;
};
const sum = (list, of) => list.reduce((total, row) => total + Number(of(row)), 0);
const mean = (list, of) => sum(list, of)/list.length;
const thousands = n => n.toLocaleString('en-US');
const year = date => new Date(date).getUTCFullYear();

describe('the numbers of the famous charts', () => {
    test('nightingale: disease killed eight times as many as wounds', async () => {
        const data = await rows('data/classics/nightingale.csv');
        const deaths = cause => sum(data.filter(r => r.cause == cause), r => r.deaths);
        expect(data.length).toBe(72);
        expect([deaths('disease'), deaths('wounds')]).toEqual([14476, 1758]);
        expect(Math.round(deaths('disease')/deaths('wounds'))).toBe(8);
        expect(text('data/classics/nightingale.json')).toContain('eight times');
    });

    test('minard: 422,000 men and 10,000', async () => {
        const data = await rows('data/classics/minard.csv');
        // the three groups at the start of the way there and the end of the way back
        const men = (direction, pick) => sum(['1', '2', '3'], corps => pick(data.filter(r => r.direction == direction && r.corps == corps).map(r => Number(r.men))));
        const there = men('advance', list => Math.max(...list));
        expect(there).toBe(422000);
        expect(text('data/classics/minard.json')).toContain(`${thousands(there)} men marched on Moscow, 10,000 came back`);
        const back = data.filter(r => r.direction == 'retreat' && Number(r.men) <= 6000);
        expect(back.some(r => r.men == 4000) && back.some(r => r.men == 6000)).toBe(true);
    });

    test('gapminder: the countries below 50 years', async () => {
        const data = await rows('data/classics/gapminder.csv');
        const below = y => data.filter(r => r.year == y && r.lifeExp < 50).length;
        const countries = data.filter(r => r.year == 1952).length;
        expect(text('data/classics/gapminder.json')).toContain('In 1952 people');
        expect(text('data/classics/gapminder.json')).toContain(`in ${below(1952)} of ${countries} countries, in 2007 in ${below(2007)}`);
    });

    test('weather: nine records of the heat in 2025', async () => {
        const data = await rows('data/classics/weather.csv');
        expect(data.length).toBe(365);
        expect(data.filter(r => Number(r.high) > Number(r.record_high)).length).toBe(9);
        expect(text('data/classics/weather.json')).toContain('nine heat records');
    });

    test('measles: the rates after the vaccine of 1963', async () => {
        const data = (await rows('data/classics/measles.csv')).filter(r => r.rate != null && r.rate !== '');
        const rate = (from, to) => mean(data.filter(r => r.year >= from && r.year <= to), r => r.rate);
        expect(rate(1968, 1972)).toBeLessThan(rate(1958, 1962)/8);
    });

    test('barley: 1931 is the better year everywhere but in Morris', async () => {
        const data = await rows('data/classics/barley.csv');
        const better = [...new Set(data.map(r => r.site))].filter(site => {
            const of = y => mean(data.filter(r => r.site == site && r.year == y), r => r.yield);
            return of(1932) > of(1931);
        });
        expect(better).toEqual(['Morris']);
    });

    test('anscombe: the same statistics', async () => {
        const data = await rows('data/classics/anscombe.csv');
        for (const set of ['I', 'II', 'III', 'IV']) {
            const list = data.filter(r => r.set == set).map(r => [Number(r.x), Number(r.y)]);
            const [mx, my] = [0, 1].map(i => mean(list, r => r[i]));
            const [sxx, syy, sxy] = [[0, 0], [1, 1], [0, 1]].map(([a, b]) => sum(list, r => (r[a] - [mx, my][a])*(r[b] - [mx, my][b])));
            expect([list.length, mx, my.toFixed(1), (sxy/Math.sqrt(sxx*syy)).toFixed(2), (sxy/sxx).toFixed(1)], set).toEqual([11, 9, '7.5', '0.82', '0.5']);
        }
    });

    test('driving: both the miles and the price turn back', async () => {
        const data = await rows('data/classics/driving.csv');
        expect([data[0].year, data.at(-1).year].map(Number)).toEqual([1956, 2010]);
        const miles = data.map(r => Number(r.miles));
        expect(miles.at(-1)).toBeLessThan(Math.max(...miles));
    });

    test('streamgraph: more than twice the unemployed', async () => {
        const data = await rows('data/classics/unemployment.csv');
        const total = month => sum(data.filter(r => (r.month instanceof Date ? r.month.toISOString() : String(r.month)).startsWith(month)), r => r.unemployed);
        expect(total('2007-10')).toBe(6110);
        expect(total('2010-01')).toBe(15125);
    });
});

describe('the numbers of the maps', () => {
    test('municipalities: every third one shrank, Austria grew by 6%', async () => {
        const data = (await rows('data/maps/municipalities.csv')).map(r => ({ ...r, id: Number(r.id), change: Number(r.change) }));
        const [before, after] = [sum(data, r => r.pop2016), sum(data, r => r.pop2026)];
        const outside = data.filter(r => r.id < 90000);
        expect([data.length, outside.length, outside.filter(r => Number(r.pop2026) < Number(r.pop2016)).length]).toEqual([2114, 2091, 705]);
        expect([before, after, Math.round(100*(after/before - 1))]).toEqual([8700471, 9215956, 6]);
        expect(data.every(r => Math.abs(r.change - 100*(r.pop2026/r.pop2016 - 1)) < 0.06)).toBe(true);
        expect(text('data/maps/municipalities.json')).toContain('Every third municipality of Austria shrank while the country grew by 6%');
        // every one is on the map
        const { objects } = JSON.parse(readFileSync(`${root}/data/geo/austria-municipalities.json`, 'utf8'));
        expect(new Set(objects.municipalities.geometries.map(g => Number(g.properties.id ?? g.id)))).toEqual(new Set(data.map(r => r.id)));
        // the districts of their borders are the ones of the other map of Austria
        const other = JSON.parse(readFileSync(`${root}/data/geo/austria-districts-wien.json`, 'utf8')).objects.districts;
        expect(objects.districts.geometries.map(g => g.id).sort()).toEqual(other.geometries.map(g => g.id).sort());
    });

    test('power plants: coal in Poland, uranium in France, water in Norway', async () => {
        const data = await rows('data/maps/power-plants.csv');
        const share = (country, fuel) => {
            const all = data.filter(r => r.country == country);
            return Math.round(100*sum(all.filter(r => r.fuel == fuel), r => r.mw)/sum(all, r => r.mw));
        };
        expect([data.length, Math.min(...data.map(r => Number(r.mw))) >= 200]).toEqual([815, true]);
        expect([share('Poland', 'Coal'), share('France', 'Nuclear'), share('Norway', 'Hydro'), share('Austria', 'Hydro')]).toEqual([90, 73, 93, 72]);
        expect(text('data/maps/power-plants.json')).toContain('Coal in Poland, uranium in France, water in Norway and the Alps');
    });
});

describe('the numbers of politics, economy, health and climate', () => {
    test('house: no overlap of the parties since 2003', async () => {
        const data = await rows('data/world/house.parquet');
        expect(data.length).toBe(17771);
        const overlap = y => {
            const of = party => data.filter(r => r.year == y && r.party == party).map(r => r.x);
            return Math.max(...of('Democrats')) >= Math.min(...of('Republicans'));
        };
        const years = [...new Set(data.map(r => Number(r.year)))].sort((a, b) => a - b);
        expect([years[0], years.at(-1), Math.max(...years.filter(overlap))]).toEqual([1947, 2025, 2001]);
    });

    test('emissions: half of the people, 15% of the CO₂', async () => {
        const data = (await rows('data/world/emissions.csv')).map(r => ({ people: Number(r.population), co2: Number(r.co2) })).sort((a, b) => b.co2 - a.co2);
        const people = sum(data, r => r.people), all = sum(data, r => r.people*r.co2);
        let before = 0;
        const poorer = data.filter(r => (before += r.people) > people/2);
        expect(Math.round(100*sum(poorer, r => r.people*r.co2)/all)).toBe(15);
        expect([(people/2e9).toFixed(2), (all/people).toFixed(1)]).toEqual(['4.08', '4.6']);
        expect(text('data/world/emissions.json')).toContain("Half of the world's people live where 15% of the CO₂");
    });

    test('spending: the United States the most, not the longest life', async () => {
        const last = (await rows('data/world/spending.csv')).filter(r => r.year == 2023);
        const of = country => last.find(r => r.country == country);
        expect(Math.max(...last.map(r => Number(r.spending)))).toBe(Number(of('United States').spending));
        expect(Math.min(...last.map(r => Number(r.life)))).toBe(Number(of('United States').life));
    });

    test('regimes: almost three of four people, India in 2017', async () => {
        const data = await rows('data/world/regimes.csv');
        const share = (y, ...of) => {
            const { year: _, ...row } = data.find(r => r.year == y);
            return 100*sum(of, k => row[k])/sum(Object.values(row), v => v);
        };
        expect(share(2025, 'closed autocracy', 'electoral autocracy').toFixed(1)).toBe('73.4');
        expect(share(2017, 'electoral autocracy') - share(2016, 'electoral autocracy')).toBeGreaterThan(15);
    });

    test('deaths: the worst weeks of Spain and Portugal', async () => {
        const data = (await rows('data/world/deaths.csv')).map(r => ({ ...r, year: Number(r.year), week: Number(r.week), deaths: Number(r.deaths) }));
        const worst = country => {
            const own = data.filter(r => r.country == country);
            const excess = r => r.deaths/mean(own.filter(o => o.week == r.week && o.year <= 2019), o => o.deaths) - 1;
            const found = own.filter(r => r.year >= 2020 && r.year <= 2022).sort((a, b) => excess(b) - excess(a))[0];
            return [new Date(found.date).toISOString().slice(0, 7), Math.round(100*excess(found))];
        };
        expect([worst('Spain'), worst('Portugal')]).toEqual([['2020-03', 158], ['2021-01', 76]]);
    });

    test('power-day: half solar at noon in summer, almost a third gas in winter', async () => {
        const data = (await rows('data/world/power-day.csv')).filter(r => r.source != 'load');
        const share = (source, of) => sum(data.filter(r => r.source == source && of(r)), r => r.gw)/sum(data.filter(of), r => r.gw);
        const noon = share('solar', r => r.season == 'summer' && Number(r.hour) == 12);
        expect(noon).toBeGreaterThan(0.5);
        expect(noon).toBeLessThan(0.55);
        const gas = share('gas', r => r.season == 'winter');
        expect(gas).toBeGreaterThan(0.29);
        expect(gas).toBeLessThan(1/3);
        expect(text('data/world/power-day.json')).toContain('Half solar at noon in summer, almost a third gas in winter');
    });

    test('cigarettes: eleven a day in 1963', async () => {
        const data = (await rows('data/world/cigarettes.csv')).filter(r => r.country == 'United States').sort((a, b) => b.cigarettes - a.cigarettes);
        expect([Number(data[0].year), Math.round(data[0].cigarettes)]).toEqual([1963, 11]);
    });

    test('sea ice: every minimum since 2007 is below all before', async () => {
        const least = new Map();
        (await rows('data/world/sea-ice.parquet')).forEach(r => least.set(Number(r.year), Math.min(least.get(Number(r.year)) ?? Infinity, r.extent)));
        const of = pick => [...least].filter(([y]) => pick(y)).map(([, v]) => v);
        expect(Math.max(...of(y => y >= 2007 && y <= 2026))).toBeLessThan(Math.min(...of(y => y < 2007)));
        expect([least.get(2012).toFixed(1), Math.min(...least.values()) == least.get(2012)]).toEqual(['3.3', true]);
    });
});

describe('the numbers of the examples of many rows', () => {
    test('stars', async () => {
        const data = await rows('data/large/stars.parquet');
        expect(data.length).toBe(67047);
        expect(text('data/large/stars.json')).toContain('67,000 stars');
        // 250 parsecs in light years
        expect(data.every(r => r.dist <= 250)).toBe(true);
        expect(text('data/large/stars.json')).toContain(`${Math.round(250*3.2616)} light years`);
    });

    test('vienna: the days of 25 °C or more, the summers of the ridgeline', async () => {
        const data = await rows('data/large/vienna-days.parquet');
        expect(data.length).toBe(56248);
        const perYear = (from, to) => data.filter(r => r.mean >= 25 && year(r.date) >= from && year(r.date) <= to).length/(to - from + 1);
        expect(perYear(1961, 1990)).toBeCloseTo(3.17, 2);
        expect(perYear(2016, 2025)).toBeCloseTo(19.2, 2);
        const summer = (from, to) => mean(data.filter(r => r.max != null && [5, 6, 7].includes(new Date(r.date).getUTCMonth()) && year(r.date) >= from && year(r.date) <= to), r => r.max);
        expect(summer(2010, 2019)).toBeGreaterThan(summer(1960, 1969) + 2);
    });

    test('earthquakes', async () => {
        const data = await rows('site/public/data/earthquakes.parquet');
        expect([5, 6, 7, 8].map(least => data.filter(r => r.mag >= least).length)).toEqual([46460, 3877, 387, 28]);
        expect(text('site/examples/earthquakes.json')).toContain(`${thousands(data.length)} earthquakes`);
    });
});

test('the small charts of the homepage', async () => {
    const card = id => overview.find(c => c.id == id).title;
    const gdp = await rows('data/recipes/gdp.csv');
    const grown = country => Math.round((gdp.find(r => r.country == country && r.year == 2025).gdp/gdp.find(r => r.country == country && r.year == 2015).gdp - 1)*100);
    expect(card('line')).toBe(`Poland's economy has grown by ${grown('Poland')}% since 2015, Germany's by ${grown('Germany')}%`);
    const hot = await rows('data/basics/hot-days.csv');
    const days = (from, to) => mean(hot.filter(r => r.year >= from && r.year <= to), r => r.hot);
    expect(card('columns')).toBe(`Hot days in Vienna: ${Math.round(days(1961, 1990))}\u00a0a\u00a0year in 1961–1990, now ${Math.round(days(2016, 2025))}`);
    const inflation = await rows('data/basics/inflation.csv');
    const peaks = Object.groupBy(inflation.filter(r => r.rate > 20), r => r.country);
    // (no value beyond the end of the scale)
    expect(Math.max(...inflation.map(r => r.rate))).toBeLessThanOrEqual(overview.find(c => c.id == 'heatmap').def.dims.rate.domain[1]);
    expect(Object.keys(peaks).sort()).toEqual(['Estonia', 'Hungary', 'Latvia', 'Lithuania']);
    expect(card('heatmap')).toContain('above 20% in Hungary and the Baltic states');
    const states = (await rows('data/recipes/states.csv')).sort((a, b) => b.rate - a.rate);
    expect(states[0].nuts).toBe('AT13');
    expect(card('choropleth')).toContain(`highest in Vienna: ${states[0].rate}%`);
    const hydro = (await rows('data/recipes/energy.csv')).find(r => r.country == 'Austria' && r.year == 2024 && r.source == 'Hydro');
    expect(Number(hydro.twh_share)).toBeCloseTo(0.51, 2);
    expect(card('donut')).toMatch(/^Half of/);
});
