import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildUnifiedStore, type UnifiedStoreHost } from '../src/data/unifiedStore';
import { buildPeriodData } from '../src/data/period-totals/period-totals';
import { buildDayProfile } from '../src/data/period-totals/day-profile';
import { DAY_MS } from '../src/core/config/constants';

//Issue #457: the day curve dived to the ground at now, because the minutes the recorder had not committed yet were
//read as minutes without production.
const MIN = 60_000;

afterEach(() => vi.useRealTimers());

function host(nowMs: number, midnight: number, committedMs: number, watts: number): any
{
    const series = [];
    for (let t = midnight; t + 5 * MIN <= committedMs; t += 5 * MIN)
    {
        series.push({ startMs: t, endMs: t + 5 * MIN, kwh: watts / 12_000 });
    }
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);
    const h: any = {
        config: { 'display-update-frequency-per-hour': 6 }, hass: { states: {}, config: {} },
        _periodPastDays: 0, _periodFutureDays: 0, _timelineMode: 'today', _chartSeries: null,
        _pvChangeSeries: series, _pvChangeSeriesPerEntity: new Map(), _gridImportChangeSeries: series,
        _gridImportChangeSeriesPerEntity: new Map(), _gridExportChangeSeries: null, _gridExportChangeSeriesPerEntity: new Map(),
        _batteryChargeChangeSeries: null, _batteryDischargeChangeSeries: null, _solarForecast: [],
        _batterySocHistory: null, _batterySocPerBankHistory: [],
        _energyDefaults: { solarStatEnergyFroms: ['sensor.pv'], gridStatEnergyFroms: ['sensor.in'], gridStatEnergyTos: [] },
        _timeRange: { start: new Date(midnight), end: new Date(midnight + DAY_MS) },
    };
    h._unifiedStore = buildUnifiedStore(h as UnifiedStoreHost);
    return h;
}

describe('the day curve at now', () =>
{
    const midnight = new Date(2026, 5, 10).getTime();
    //57 seconds and 276 seconds after the last bucket closed, then with the recorder a whole slot behind.
    it.each([[12 * 60 + 0.95, 12 * 60], [12 * 60 + 4.6, 12 * 60], [12 * 60 + 9, 12 * 60 + 5], [12 * 60 + 19, 12 * 60 + 5]])(
        'keeps the height it had, at minute %f with readings up to %f', (now, committed) =>
        {
            const h = host(midnight + now * MIN, midnight, midnight + committed * MIN, 2160);
            for (const target of ['production', 'grid'] as const)
            {
                const [strand] = buildDayProfile(h, target, h._timeRange.start.getTime() + now * MIN, midnight + now * MIN);
                const drawn = strand.values.filter((v) => v !== null) as number[];
                expect(Math.min(...drawn)).toBeCloseTo(2.16, 6);
                expect(Math.max(...drawn)).toBeCloseTo(2.16, 6);
                //And the period total is what was measured, neither more nor less.
                const total = buildPeriodData(h, target).layers[0].values.reduce((a, b) => a + b, 0);
                expect(total).toBeCloseTo((2.16 * committed) / 60, 6);
            }
        });
});
