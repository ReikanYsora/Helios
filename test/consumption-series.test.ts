import { describe, it, expect } from 'vitest';
import { buildConsumptionSeries } from '../src/charts/charts-generic';
import { HOUR_MS } from '../src/core/config/constants';

//Issue #474: on the D - D+2 window the default consumption chart only had data up to "now", so the two future days
//stayed blank although the solar forecast was loaded. The forecast now rides along as a dashed line.
const DAY = 24 * HOUR_MS;
function store(days: number, nowBucket: number, fc: (i: number) => number | null)
{
    const n = days * 24;
    const prod = Array.from({ length: n }, (_, i) => (i <= nowBucket ? 1000 : null));
    const gi   = Array.from({ length: n }, (_, i) => (i <= nowBucket ? (i < 2 ? 11000 : 200) : null));
    const ge   = Array.from({ length: n }, (_, i) => (i <= nowBucket ? 0 : null));
    const bat  = Array.from({ length: n }, (): number | null => null);
    return { production: prod, gridImport: gi, gridExport: ge, generator: Array.from({ length: n }, (): number | null => null), battery: bat, forecast: Array.from({ length: n }, (_, i) => fc(i)), storeStartMs: 0, stepMs: HOUR_MS };
}

describe('buildConsumptionSeries', () =>
{
    it('adds the solar forecast as a dashed line over the future days of the D - D+2 window', () =>
    {
        const s = buildConsumptionSeries(store(3, 11, i => ((i % 24) >= 9 && (i % 24) <= 15 ? 3000 : 0)), 0, 3 * DAY, '#home', '#fc');
        expect(s).toHaveLength(2);
        const [cons, fc] = s;
        expect(cons.pts).toHaveLength(12);                       //measured load ends at "now"
        expect(cons.pts[0].v).toBe(12000);                        //night grid import spike shows up in the load
        expect(fc.dashed).toBe(true);
        expect(fc.lineOnly).toBe(true);
        expect(fc.color).toBe('#fc');
        expect(fc.pts).toHaveLength(72);                          //forecast spans all three days
        expect(fc.pts.filter(p => p.t > DAY && p.v > 0).length).toBe(14);   //D+1 and D+2 carry production
    });

    it('omits the forecast line when no forecast is configured (all null or zero)', () =>
    {
        expect(buildConsumptionSeries(store(3, 11, () => null), 0, 3 * DAY, '#home', '#fc')).toHaveLength(1);
        expect(buildConsumptionSeries(store(1, 11, () => 0), 0, DAY, '#home', '#fc')).toHaveLength(1);
    });

    it('clips both lines to the visible range and floors negative forecast values', () =>
    {
        const s = buildConsumptionSeries(store(3, 11, i => (i === 30 ? -5 : 500)), 0, DAY, '#home', '#fc');
        expect(s[1].pts.every(p => p.t <= DAY)).toBe(true);
        expect(s[1].pts).toHaveLength(24);
        const all = buildConsumptionSeries(store(3, 11, i => (i === 30 ? -5 : 500)), 0, 3 * DAY, '#home', '#fc');
        expect(all[1].pts.find(p => p.t === 30.5 * HOUR_MS)?.v).toBe(0);
    });
});
