import { describe, it, expect } from 'vitest';
import { interpretBuildings, type RawBuilding } from '../src/scene/buildings';
import { interiorPoint, pointInPolygon, type Point } from '../src/core/render-kit/geometry';
import { buildingPoints, type HeliosConfig } from '../src/core/config/helios-config';

const box = (x: number, y: number, osmHeightM: number): RawBuilding => ({
    footprint: [[x - 4, y - 4], [x + 4, y - 4], [x + 4, y + 4], [x - 4, y + 4]],
    centerX: x, centerY: y, osmHeightM, distanceM: Math.max(0, Math.hypot(x, y) - 4),
});
//Distinct heights, so that nothing is merged and each building can be found again.
const street = [box(0, 0, 5), box(20, 0, 6), box(45, 0, 7), box(90, 0, 8)];
const opts   = { radiusM: 100, count: 50, realSize: true, fixedHeightM: 5, clusterRadiusM: 0 };
const homes  = (o: object, raw = street): number[] => interpretBuildings(raw, { ...opts, ...o }).filter((b) => b.isHome).map((b) => b.height).sort();

describe('the buildings of the home', () =>
{
    it('leaves everything as it was when nothing is picked', () =>
    {
        expect(homes({})).toEqual([5]);
        expect(homes({ clusterRadiusM: 25 })).toEqual([5, 6]);
    });
    it('adds a far building without taking the ones in between', () =>
    {
        expect(homes({ include: [[45, 0]] })).toEqual([5, 7]);
    });
    it('keeps a building out of the cluster, never the house itself', () =>
    {
        expect(homes({ clusterRadiusM: 50, exclude: [[20, 0]] })).toEqual([5, 7]);
        expect(homes({ exclude: [[0, 0]] })).toEqual([5]);
    });
    it('draws a picked building past the count', () =>
    {
        expect(homes({ count: 1, include: [[90, 0]] })).toEqual([5, 8]);
    });
    it('takes the picked building for the house when the map has none at the home', () =>
    {
        const far = [box(40, 0, 6), box(60, 0, 7)];
        expect(interpretBuildings(far, opts).some((b) => b.placeholder)).toBe(true);
        const picked = interpretBuildings(far, { ...opts, include: [[60, 0]] });
        expect(picked.some((b) => b.placeholder)).toBe(false);
        expect(picked.filter((b) => b.isHome).map((b) => b.height)).toEqual([7]);
    });
    it('ignores a point that falls on nothing', () =>
    {
        expect(homes({ include: [[33, 33]] })).toEqual([5]);
    });
});

describe('a point inside a footprint', () =>
{
    it('stays inside an L and a U, where the centroid does not', () =>
    {
        const u: Point[] = [[0, 0], [30, 0], [30, 30], [26, 30], [26, 4], [4, 4], [4, 30], [0, 30]];
        const l: Point[] = [[0, 0], [30, 0], [30, 3], [3, 3], [3, 30], [0, 30]];
        for (const ring of [u, l, [...u].reverse()])
        {
            const [x, y] = interiorPoint(ring);
            expect(pointInPolygon(x, y, ring)).toBe(true);
        }
    });
});

describe('the options as written by hand', () =>
{
    const cfg = (c: object): HeliosConfig => c as HeliosConfig;
    it('reads points as text or pairs and drops the rest', () =>
    {
        expect(buildingPoints(cfg({ 'home-buildings': ['48.1, 2.3', [48.2, 2.4], 'x', '91,0', null, '48', { a: 1 }] }), 'home-buildings'))
            .toEqual([{ lat: 48.1, lon: 2.3 }, { lat: 48.2, lon: 2.4 }]);
        expect(buildingPoints(cfg({ 'home-buildings': '48.1,2.3' }), 'home-buildings')).toEqual([]);
        expect(buildingPoints(undefined, 'home-buildings')).toEqual([]);
    });
});
