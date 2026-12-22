import { describe, it, expect, vi } from 'vitest';
import { fetchHaSolarForecast } from '../src/data/energy-forecast';

//Issue #448: with Yesterday as the period shown at load, the forecast of the day before never appeared.
function host(callWS: ReturnType<typeof vi.fn>): any
{
    return {
        hass: { callWS }, _energyDefaults: { solarForecastEntryIds: [] }, _energyDefaultsLoaded: false,
        _periodPastDays: 1, _periodFutureDays: -1, _haSolarForecast: [], _haSolarForecastLoaded: false,
        _haSolarForecastFetching: false, _haSolarForecastFetchedAt: 0, _haSolarForecastCoveredPastDays: 0, requestUpdate: vi.fn(),
    };
}
const answer = async (msg: { type: string }): Promise<unknown> => (msg.type === 'helios_forecast/series'
    ? { points: [{ t: '2026-09-14T12:00:00Z', pv_w: 900 }] }
    : { entry: { wh_hours: {} } });

describe('the past forecast', () =>
{
    it('waits for the preferences, which say whom to ask', async () =>
    {
        const callWS = vi.fn(answer);
        const h = host(callWS);
        await fetchHaSolarForecast(h);
        expect(callWS).not.toHaveBeenCalled();

        h._energyDefaults = { solarForecastEntryIds: ['entry'] };
        h._energyDefaultsLoaded = true;
        await fetchHaSolarForecast(h);
        expect(h._haSolarForecast).toHaveLength(1);
        expect(h._haSolarForecastCoveredPastDays).toBe(1);
    });

    it('is asked for again when the period grew while the answer was on its way', async () =>
    {
        const callWS = vi.fn(answer);
        const h = host(callWS);
        Object.assign(h, { _energyDefaults: { solarForecastEntryIds: ['entry'] }, _energyDefaultsLoaded: true, _periodPastDays: 0 });
        const first = fetchHaSolarForecast(h);
        h._periodPastDays = 1;
        await first;
        await fetchHaSolarForecast(h);
        expect(callWS).toHaveBeenCalledTimes(2);
    });
});
