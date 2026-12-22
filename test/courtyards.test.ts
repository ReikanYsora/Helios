import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchOfmBuildingRings, lonLatToTile } from '../src/scene/openfreemap';
import { parseOfmBuildings, interpretBuildings } from '../src/scene/buildings';

//Issue #446: a building with a courtyard was drawn as a solid block, its inner rings thrown away.

//Just enough of an MVT encoder for one polygon layer: varints, length-delimited fields, zigzag geometry.
const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) + 128, ...varint(Math.floor(n / 128))]);
const field  = (id: number, bytes: number[]): number[] => [id * 8 + 2, ...varint(bytes.length), ...bytes];
const zig    = (n: number): number => (n < 0 ? -2 * n - 1 : 2 * n);
const text   = (s: string): number[] => [...new TextEncoder().encode(s)];
function geometry(rings: number[][][]): number[]
{
    let x = 0;
    let y = 0;
    const out: number[] = [];
    for (const ring of rings)
    {
        ring.forEach(([px, py], i) =>
        {
            if (i < 2)
            {
                out.push(i === 0 ? 1 + 8 : 2 + 8 * (ring.length - 1));
            }
            out.push(zig(px - x), zig(py - y));
            x = px; y = py;
        });
        out.push(7 + 8);
    }
    return out.flatMap(varint);
}
const tile = (features: number[][][][]): Uint8Array => new Uint8Array(field(3, [
    ...field(1, text('building')),
    ...features.flatMap((rings) => field(2, [3 * 8, 3, ...field(4, geometry(rings))])),
    5 * 8, ...varint(4096),
]));
//Clockwise on screen (y down) is an exterior ring in a tile; the other way round is a hole.
const box  = (x: number, y: number, s: number): number[][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const hole = (x: number, y: number, s: number): number[][] => [...box(x, y, s)].reverse();

const LAT = 48;
const LON = 11;
const at  = lonLatToTile(LON, LAT, 14);
const px  = Math.round((at.x - Math.floor(at.x)) * 4096);
const py  = Math.round((at.y - Math.floor(at.y)) * 4096);

afterEach(() => vi.unstubAllGlobals());

describe('courtyards', () =>
{
    it('stay holes from the tile to the drawn volume, each in its own building', async () =>
    {
        //One feature, two buildings: the first has a yard, the second has none.
        const data = tile([[box(px - 60, py - 60, 120), hole(px - 30, py - 30, 60), box(px + 150, py, 40)]]);
        vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('.pbf')
            ? { ok: true, arrayBuffer: async () => data.buffer }
            : { ok: true, json: async () => ({ tiles: ['https://t/{z}/{x}/{y}.pbf'] }) }));

        const rings = await fetchOfmBuildingRings(LAT, LON, 60);
        expect(rings?.map((r) => r.holes?.length ?? 0)).toEqual([1, 0]);

        const raw = parseOfmBuildings(rings!, LAT, LON, 250);
        expect(raw.map((b) => b.holes?.length ?? 0).sort()).toEqual([0, 1]);

        for (const realSize of [true, false])   //merged with its neighbours, or left alone
        {
            const drawn = interpretBuildings(raw, { radiusM: 250, count: 10, realSize, fixedHeightM: 6, clusterRadiusM: 250 });
            expect(drawn.flatMap((b) => b.holes ?? [])).toHaveLength(1);
        }
    });
});
