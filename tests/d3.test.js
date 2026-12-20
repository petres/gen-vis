import { describe, test, expect, beforeAll } from 'vitest';
import * as d3 from '@/utils/d3';
import { scaleLinear, scaleSequentialLog } from '@/vendor/d3/d3-scale/index.js';
import * as chromatic from '@/vendor/d3/d3-scale-chromatic/index.js';
import { geoConicConformal } from '@/vendor/d3/d3-geo/index.js';
import { projections } from '@/coords/geo-map';
import { projectionNames } from '@/coords/geo';

beforeAll(async () => {
    await d3.loadColors();
    await d3.loadMore({});
});

describe('the registries of the names of definitions', () => {
    test('scales, interpolators, schemes and projections', () => {
        expect(d3.named(d3.scales, 'linear')).toBe(scaleLinear);
        expect(d3.named(d3.scales, 'sequentialLog')).toBe(scaleSequentialLog);
        expect(d3.interpolator('Blues')).toBe(chromatic.interpolateBlues);
        expect(d3.schemeColors('Tableau10')).toBe(chromatic.schemeTableau10);
        expect(d3.named(projections, 'conicConformal')).toBe(geoConicConformal);
    });

    test('the first letter in any case', () => {
        expect(d3.interpolator('blues')).toBe(chromatic.interpolateBlues);
        expect(d3.named(d3.scales, 'Linear')).toBe(scaleLinear);
    });

    test('unknown names', () => {
        expect(d3.named(d3.scales, 'unknown')).toBeUndefined();
        expect(d3.named(d3.scales, 'constructor')).toBeUndefined();
        expect(d3.named(projections, 'path')).toBeUndefined();
        expect(d3.interpolator(undefined)).toBeUndefined();
    });

    // the names are known before the colors and the projections are loaded
    test('the names of the colors and the projections are the ones of d3', async () => {
        const colors = await import('@/utils/colors.js');
        // in any order: the exports of a module of the tests are in the one of the code
        expect(Object.keys(d3.interpolatorNames).sort()).toEqual(Object.keys(colors.interpolators).sort());
        expect(Object.keys(d3.schemeNames).sort()).toEqual(Object.keys(colors.schemes).sort());
        expect(projectionNames).toEqual(Object.keys(projections));
    });
});
