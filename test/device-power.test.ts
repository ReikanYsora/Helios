import { describe, it, expect } from 'vitest';
import { deviceWattsAt, parseRates } from '../src/data/sources/device-consumption';

//Issue #463: a wallbox whose meter reports once an hour, read in the middle of its charge.
const MIN = 60_000;
const dev = { statConsumption: 'sensor.kwh', statRate: 'sensor.w', name: 'Wallbox', index: 0 } as any;
const change = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ startMs: i * 5 * MIN, endMs: (i + 1) * 5 * MIN, kwh: i === 11 ? 4.4 : 0 }));

describe('a device at a past instant', () =>
{
    const rates = parseRates({
        'sensor.w': [
            { start: 0, end: 5 * MIN, mean: 0 },
            { start: 30 * MIN, end: 35 * MIN, mean: 2887 },
            { start: 35 * MIN, end: 40 * MIN, mean: null },
        ],
        'sensor.other': [],
    }, ['sensor.w', 'sensor.other']);

    it('is read from its own power sensor when it has one', () =>
    {
        const host = { _deviceChangeSeries: new Map([['sensor.kwh', change]]), _deviceRateSeries: rates };
        expect(deviceWattsAt(host, dev, 32 * MIN)).toBe(2887);
        expect(deviceWattsAt(host, dev, 2 * MIN)).toBe(0);          //a measured zero is a zero
        expect(deviceWattsAt(host, dev, 37 * MIN)).toBeNull();      //a missing bucket is unknown, not the meter's guess
    });

    it('keeps its meter when there is no sensor, or none with statistics', () =>
    {
        const host = { _deviceChangeSeries: new Map([['sensor.kwh', change]]), _deviceRateSeries: rates };
        expect(deviceWattsAt(host, { ...dev, statRate: '' }, 57 * MIN)).toBeGreaterThan(0);
        expect(deviceWattsAt(host, { ...dev, statRate: 'sensor.other' }, 57 * MIN)).toBeGreaterThan(0);
        expect(rates.has('sensor.other')).toBe(false);
    });
});
