import { describe, expect, it } from 'vitest';
import { dayCost, daySelfSufficiency, type DayTotalsHost } from '../src/data/day-totals';

const HOUR = 3_600_000;
const MIDNIGHT = new Date(2026, 9, 2).getTime();
const at = (h: number): number => MIDNIGHT + h * HOUR;
const hours = (from: number, values: number[]) => values.map((kwh, i) => ({ startMs: at(from + i), endMs: at(from + i + 1), kwh }));

const EMPTY: DayTotalsHost = {
    _costImportSeries: null, _costExportSeries: null, _pvChangeSeries: null, _gridImportChangeSeries: null,
    _generatorChangeSeries: null, _gridExportChangeSeries: null, _batteryChargeChangeSeries: null, _batteryDischargeChangeSeries: null,
};

describe('the cost of the day (#458)', () =>
{
    const host = { ...EMPTY, _costImportSeries: hours(-2, [5, 5, 0.5, 0.25, 1]), _costExportSeries: hours(0, [0, 0.1, 0]) };

    it('adds up since midnight, yesterday left out, sales taken off', () =>
    {
        expect(dayCost(host, at(3))).toBeCloseTo(1.65);
    });

    it('stops at the instant shown', () =>
    {
        expect(dayCost(host, at(1))).toBeCloseTo(0.5);
        expect(dayCost(host, at(-0.5))).toBeCloseTo(10);
    });

    it('says nothing for a day it has nothing on', () =>
    {
        expect(dayCost(host, at(30))).toBeNull();
        expect(dayCost(EMPTY, at(3))).toBeNull();
    });
});

describe('self-sufficiency', () =>
{
    it('is the share of the home the grid did not bring', () =>
    {
        const host = {
            ...EMPTY,
            _pvChangeSeries: hours(0, [4]), _gridImportChangeSeries: hours(0, [1]), _gridExportChangeSeries: hours(0, [2]),
            _batteryChargeChangeSeries: hours(0, [1]), _batteryDischargeChangeSeries: hours(0, [2]),
        };
        expect(daySelfSufficiency(host, at(1))).toBeCloseTo(0.75);   //4 kWh used, 1 bought
        expect(daySelfSufficiency({ ...host, _generatorChangeSeries: hours(0, [4]) }, at(1))).toBeCloseTo(0.375);   //a generator counts as bought: 8 used, 5 bought
    });

    it('is never under zero when the grid also fills the battery, and unknown without a home to speak of', () =>
    {
        const night = { ...EMPTY, _gridImportChangeSeries: hours(0, [5]), _batteryChargeChangeSeries: hours(0, [4]) };
        expect(daySelfSufficiency(night, at(1))).toBe(0);
        expect(daySelfSufficiency({ ...EMPTY, _gridImportChangeSeries: hours(0, [0]) }, at(1))).toBeNull();
        expect(daySelfSufficiency(EMPTY, at(1))).toBeNull();
    });
});
