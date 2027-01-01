import { describe, expect, it } from 'vitest';
import { buildConsumptionSeries } from '../src/charts/charts-generic';
import { firstAvailableChartTarget } from '../src/charts/chart-target-availability';
import { consumptionLoad } from '../src/core/energy';
import { HOUR_MS } from '../src/core/config/constants';
import type { HeliosConfig } from '../src/core/config/helios-config';
import { parseEnergyPrefs, unionChangeMeters } from '../src/data/sources/energy-prefs';
import { refreshGenerator, withGenerator, type GeneratorHost } from '../src/data/sources/generator';
import { KeyedFetch } from '../src/data/source-fetch';

const parsed = () => parseEnergyPrefs({
    energy_sources: [
        { type: 'grid', name: 'Generator', stat_energy_from: 'sensor.gen_kwh', stat_rate: 'sensor.gen_w', stat_cost: 'sensor.fuel', number_energy_price: 0.9 },
        { type: 'grid', name: 'Utility', stat_energy_from: 'sensor.in_kwh', stat_energy_to: 'sensor.out_kwh', stat_rate: 'sensor.net_w', number_energy_price: 0.2 },
    ],
});
const config = { 'generator-source': 'sensor.gen_kwh' } as HeliosConfig;

describe('withGenerator', () =>
{
    it('changes nothing without the option, or for a meter the dashboard does not have', () =>
    {
        const d = parsed();
        expect(withGenerator(d, undefined)).toBe(d);
        expect(withGenerator(d, { 'generator-source': 'sensor.gone' } as HeliosConfig)).toBe(d);
        expect(d.gridStatEnergyFroms).toEqual(['sensor.gen_kwh', 'sensor.in_kwh']);
    });

    it('moves the source out of the grid, its name and price included', () =>
    {
        const d = withGenerator(parsed(), config);
        expect(d.generatorStatEnergyFroms).toEqual(['sensor.gen_kwh']);
        expect(d.generatorStatRates).toEqual(['sensor.gen_w']);
        expect(d.generatorName).toBe('Generator');
        expect(d.gridStatEnergyFroms).toEqual(['sensor.in_kwh']);
        expect(d.gridStatEnergyTos).toEqual(['sensor.out_kwh']);
        expect(d.gridStatRates).toEqual(['sensor.net_w']);
        expect(d.gridName).toBe('Utility');
        expect(d.gridImportPriceNumbers).toEqual([0.2]);
        expect(d.gridStatCosts).toContain('sensor.fuel');      //fuel stays in what the home costs
    });

    it('settles, asks the recorder for the same meters, and can be undone', () =>
    {
        const raw = parsed();
        const d   = withGenerator(raw, config);
        expect(withGenerator(d, config)).toBe(d);
        expect([...unionChangeMeters(d)].sort()).toEqual([...unionChangeMeters(raw)].sort());
        expect(withGenerator(d, undefined)).toEqual(raw);
    });

    it('leaves a generator as the only source standing', () =>
    {
        const d = withGenerator(parseEnergyPrefs({ energy_sources: [{ type: 'grid', stat_energy_from: 'sensor.gen_kwh' }] }), config);
        expect(d.gridStatEnergyFroms).toEqual([]);
        expect(firstAvailableChartTarget({ 'chip-home-visible': false } as HeliosConfig, d)).toBe('generator');
    });
});

describe('refreshGenerator', () =>
{
    const host = (state: string): GeneratorHost => ({
        hass: { states: { 'sensor.gen_w': { state, attributes: { unit_of_measurement: 'kW' } } } } as unknown as GeneratorHost['hass'],
        _energyDefaults: { ...withGenerator(parsed(), config), generatorStatEnergyFroms: [] },
        _periodPastDays: 0, _storeFetchPeriod: 'hour', _generatorValue: null, _generatorChangeSeries: [], _generatorFetch: new KeyedFetch(),
        requestUpdate: () => { /* nothing to render */ },
    });

    it('reads live watts, never below zero, and nothing from a sensor that is gone', () =>
    {
        const read = (state: string): number | null =>
        {
            const h = host(state);
            refreshGenerator(h);
            return h._generatorValue;
        };
        expect(read('2.846')).toBeCloseTo(2846);
        expect(read('-0.004')).toBe(0);
        expect(read('unavailable')).toBeNull();
    });

    it('drops its history with its meter', () =>
    {
        const h = host('0');
        refreshGenerator(h);
        expect(h._generatorChangeSeries).toBeNull();
    });
});

describe('the home on a generator', () =>
{
    it('is fed by it while the grid is down', () =>
    {
        expect(consumptionLoad(0, 0, 0, 0, 2846)).toBe(2846);
        expect(consumptionLoad(500, 0, 0, 1000, 2846)).toBe(2346);   //some of it charges the battery
    });

    it('draws a load from the generator alone', () =>
    {
        const store = { production: [null], gridImport: [null], gridExport: [null], battery: [null], generator: [2846], forecast: [null], storeStartMs: 0, stepMs: HOUR_MS };
        expect(buildConsumptionSeries(store, 0, HOUR_MS, '#home', '#fc')[0].pts).toEqual([{ t: HOUR_MS / 2, v: 2846 }]);
    });
});
