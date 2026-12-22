import { describe, it, expect, vi } from 'vitest';
import { parseEnergyPrefs, subscribeEnergyPrefs, type EnergyPrefsHost, freshEnergyDefaults } from '../src/data/sources/energy-prefs';

//A minimal EnergyPrefsHost. `admin` drives hass.user.is_admin (undefined = unknown/older core);
//`subscribeEvents` is a spy so tests can assert whether the doomed WS call was even attempted.
function fakeHost(admin: boolean | undefined, subscribeEvents: ReturnType<typeof vi.fn>): EnergyPrefsHost & { requestUpdate: ReturnType<typeof vi.fn> }
{
    return {
        hass: {
            states: {},
            config: {} as any,
            connection: { subscribeEvents },
            callWS: vi.fn().mockResolvedValue({}),
            language: 'en',
            user: admin === undefined ? undefined : { is_admin: admin },
        } as any,
        _energyDefaults:       freshEnergyDefaults(),
        _energyDefaultsLoaded: false,
        _energyPrefsUnsub:     undefined,
        requestUpdate:         vi.fn(),
    };
}

//Flush the microtask queue so the fire-and-forget promise chains inside subscribeEnergyPrefs settle.
async function flush(): Promise<void>
{
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

//A Dutch dual-tariff grid: two flow_from meters (low/high tariff), sharing ONE live price entity, and HA's cost
//sensors re-registered once (so the clean `<meter>_cost` id is dead, `energy/info` points at `_cost_2`) - the
//exact shape reported in #410.
function dualTariffPrefs(): { energy_sources: Record<string, unknown>[] }
{
    return {
        energy_sources: [
            {
                type: 'grid',
                flow_from: [
                    {
                        stat_energy_from: 'sensor.energy_consumption_tarif_1',
                        entity_energy_price: 'sensor.electricity_price_consumption',
                    },
                    {
                        stat_energy_from: 'sensor.energy_consumption_tarif_2',
                        entity_energy_price: 'sensor.electricity_price_consumption',
                    },
                ],
                flow_to: [],
            },
        ],
    };
}

describe('parseEnergyPrefs cost sensors (#410)', () =>
{
    it('prefers energy/info\'s cost_sensors map over the derived `<meter>_cost` guess', () =>
    {
        const costSensors = {
            'sensor.energy_consumption_tarif_1': 'sensor.energy_consumption_tarif_1_cost_2',
            'sensor.energy_consumption_tarif_2': 'sensor.energy_consumption_tarif_2_cost_2',
        };
        const out = parseEnergyPrefs(dualTariffPrefs(), costSensors);
        expect(out.gridStatCosts).toEqual([
            'sensor.energy_consumption_tarif_1_cost_2',
            'sensor.energy_consumption_tarif_2_cost_2',
        ]);
    });

    it('falls back to the `<meter>_cost` guess when the map has no entry (older core, failed fetch)', () =>
    {
        const out = parseEnergyPrefs(dualTariffPrefs());
        expect(out.gridStatCosts).toEqual([
            'sensor.energy_consumption_tarif_1_cost',
            'sensor.energy_consumption_tarif_2_cost',
        ]);
    });

    it('falls back per-meter when the map only covers some of the flows', () =>
    {
        const out = parseEnergyPrefs(dualTariffPrefs(), {
            'sensor.energy_consumption_tarif_1': 'sensor.energy_consumption_tarif_1_cost_2',
        });
        expect(out.gridStatCosts).toEqual([
            'sensor.energy_consumption_tarif_1_cost_2',
            'sensor.energy_consumption_tarif_2_cost',
        ]);
    });
});

describe('parseEnergyPrefs price dedup (#410)', () =>
{
    it('a dual-tariff grid sharing one price entity resolves to a single price, not a multi-tariff bail', () =>
    {
        const out = parseEnergyPrefs(dualTariffPrefs());
        //Both flows carry the same entity; singlePrice() only bails to the cost-statistic path on a GENUINE
        //multiple, so this must dedupe to one, letting the live-price fallback work.
        expect(out.gridImportPrices).toEqual(['sensor.electricity_price_consumption']);
    });

    it('two genuinely different price entities are both kept', () =>
    {
        const prefs = {
            energy_sources: [
                {
                    type: 'grid',
                    flow_from: [
                        { stat_energy_from: 'sensor.grid_low',  entity_energy_price: 'sensor.price_low' },
                        { stat_energy_from: 'sensor.grid_high', entity_energy_price: 'sensor.price_high' },
                    ],
                    flow_to: [],
                },
            ],
        };
        const out = parseEnergyPrefs(prefs);
        expect(out.gridImportPrices).toEqual(['sensor.price_low', 'sensor.price_high']);
    });
});

describe('parseEnergyPrefs battery banks (#422)', () =>
{
    it('keeps each battery source\'s rate paired with its own meters, alongside the flat lists', () =>
    {
        const prefs = {
            energy_sources: [
                {
                    type: 'battery',
                    stat_energy_from: 'sensor.marstek_discharged',
                    stat_energy_to:   'sensor.marstek_charged',
                    power_config:     { stat_rate: 'sensor.marstek_power' },
                },
                {
                    type: 'battery',
                    stat_energy_from: 'sensor.bank1_discharged',
                    stat_energy_to:   'sensor.bank1_charged',
                    stat_rate:        'sensor.bank1_power',
                },
                {
                    type: 'battery',
                    stat_energy_from: 'sensor.bank2_discharged',
                    stat_energy_to:   'sensor.bank2_charged',
                },
            ],
        };
        const d = parseEnergyPrefs(prefs);
        expect(d.batteryBanks).toEqual([
            { rates: ['sensor.marstek_power'], tos: ['sensor.marstek_charged'], froms: ['sensor.marstek_discharged'] },
            { rates: ['sensor.bank1_power'],   tos: ['sensor.bank1_charged'],   froms: ['sensor.bank1_discharged'] },
            { rates: [],                       tos: ['sensor.bank2_charged'],   froms: ['sensor.bank2_discharged'] },
        ]);
        //The flat lists are unchanged by the per-bank view.
        expect(d.batteryStatRates).toEqual(['sensor.marstek_power', 'sensor.bank1_power']);
        expect(d.batteryStatEnergyTos).toEqual(['sensor.marstek_charged', 'sensor.bank1_charged', 'sensor.bank2_charged']);
        expect(d.batterySourcesWithoutRate).toBe(1);
    });
});

describe('subscribeEnergyPrefs non-admin retry storm (#415)', () =>
{
    it('never calls subscribeEvents for a known non-admin user', async () =>
    {
        const subscribeEvents = vi.fn();
        const host = fakeHost(false, subscribeEvents);
        subscribeEnergyPrefs(host);
        await flush();
        expect(subscribeEvents).not.toHaveBeenCalled();
        //The one-shot energy/get_prefs fetch still ran (non-admin users CAN call it).
        expect(host.hass.callWS).toHaveBeenCalled();
    });

    it('leaves the guard set for a non-admin user, so the one-shot fetch is not re-fired on every render', async () =>
    {
        //The #415 fix skipped the doomed subscription for a non-admin viewer but returned WITHOUT setting the
        //guard. helios-card.ts's updated() re-calls subscribeEnergyPrefs whenever the guard is empty, and the
        //one-shot fetch rewrites _energyDefaults (a fresh object) + requestUpdate() each time it lands: a fetch
        //per render, forever, for every non-admin viewer. The guard must hold after the first call.
        const subscribeEvents = vi.fn();
        const host = fakeHost(false, subscribeEvents);
        subscribeEnergyPrefs(host);
        await flush();
        expect(host._energyPrefsUnsub).toBeDefined();
        const fetches = (host.hass.callWS as ReturnType<typeof vi.fn>).mock.calls.length;
        expect(fetches).toBeGreaterThan(0);

        //What updated() does on every subsequent pass: with the guard set, this must be a no-op.
        for (let i = 0; i < 25; i++)
        {
            subscribeEnergyPrefs(host);
        }
        await flush();
        expect((host.hass.callWS as ReturnType<typeof vi.fn>).mock.calls.length).toBe(fetches);
        expect(subscribeEvents).not.toHaveBeenCalled();
    });

    it('still attempts the subscription for an admin user', async () =>
    {
        const subscribeEvents = vi.fn().mockResolvedValue(() => {});
        const host = fakeHost(true, subscribeEvents);
        subscribeEnergyPrefs(host);
        await flush();
        expect(subscribeEvents).toHaveBeenCalledTimes(1);
    });

    it('still attempts the subscription when admin status is unknown (older core / test harness)', async () =>
    {
        const subscribeEvents = vi.fn().mockResolvedValue(() => {});
        const host = fakeHost(undefined, subscribeEvents);
        subscribeEnergyPrefs(host);
        await flush();
        expect(subscribeEvents).toHaveBeenCalledTimes(1);
    });

    it('does not retry on every subsequent call after subscribeEvents rejects (the actual #415 loop)', async () =>
    {
        //is_admin unknown, so the pre-check doesn't skip it; the rejection itself is what must stick.
        const subscribeEvents = vi.fn().mockRejectedValue(new Error('Unauthorized'));
        const host = fakeHost(undefined, subscribeEvents);

        //Simulate what helios-card.ts's updated() does on every single hass state change: call subscribeEnergyPrefs
        //again whenever the guard isn't set. Before the fix this retried the doomed subscription every time.
        for (let i = 0; i < 20; i++)
        {
            subscribeEnergyPrefs(host);
            await flush();
        }
        expect(subscribeEvents).toHaveBeenCalledTimes(1);
        //The guard must be left set so a caller checking it (helios-card.ts's `!this._energyPrefsUnsub`) stops
        //calling in altogether, not just internally short-circuit.
        expect(host._energyPrefsUnsub).toBeDefined();
    });
});

//The Energy dashboard's power rework moved the live-power slot into a `power[]` array on each source. A
//dashboard written that way carries nothing at the top of the source, so a reader that only looks there
//reports "no live power sensor" while HA's own tile shows one (#440).
describe('live power slot, every shape the core has written', () =>
{
    it('reads the grid sensor from the power[] array', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:              'grid',
                flow_from:         [{ stat_energy_from: 'sensor.import' }],
                flow_to:           [{ stat_energy_to: 'sensor.export' }],
                power:             [{ power_config: { stat_rate: 'sensor.grid_power' }, stat_rate: 'sensor.grid_power' }],
            }],
        });
        expect(out.gridStatRates).toEqual(['sensor.grid_power']);
    });

    it('still reads the older top-level and power_config shapes', () =>
    {
        const top = parseEnergyPrefs({ energy_sources: [{ type: 'grid', stat_rate: 'sensor.old_top' }] });
        expect(top.gridStatRates).toEqual(['sensor.old_top']);

        const cfg = parseEnergyPrefs({ energy_sources: [{ type: 'grid', power_config: { stat_rate: 'sensor.old_cfg' } }] });
        expect(cfg.gridStatRates).toEqual(['sensor.old_cfg']);
    });

    it('does not count the same entity twice when an entry repeats it', () =>
    {
        //The new shape writes the entity at both levels of its own entry, which would otherwise be summed
        //into the live grid figure twice.
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:  'grid',
                power: [{ power_config: { stat_rate: 'sensor.grid_power' }, stat_rate: 'sensor.grid_power' }],
            }],
        });
        expect(out.gridStatRates).toEqual(['sensor.grid_power']);
    });

    it('reads a battery wired in the new shape, and keeps HA discharge-positive flipped', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:              'battery',
                stat_energy_from:  'sensor.batt_out',
                stat_energy_to:    'sensor.batt_in',
                power:             [{ power_config: { stat_rate: 'sensor.batt_power' } }],
            }],
        });
        expect(out.batteryStatRates).toEqual(['sensor.batt_power']);
        expect(out.batterySourcesWithoutRate).toBe(0);
        expect(out.invertedRateEntities).toContain('sensor.batt_power');
    });

    it('reads a solar source wired in the new shape', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{ type: 'solar', stat_energy_from: 'sensor.pv', power: [{ stat_rate: 'sensor.pv_power' }] }],
        });
        expect(out.solarStatRates).toEqual(['sensor.pv_power']);
    });
});

//The forecast curve is drawn per solar source, from the provider attached to it in the Energy dashboard.
//Installing Helios Forecast is not enough, and nothing told the user so: the card simply drew no future.
describe('forecast provider, counted per solar source', () =>
{
    it('counts a solar source that carries no forecast provider', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{ type: 'solar', stat_energy_from: 'sensor.pv' }],
        });
        expect(out.solarSources).toBe(1);
        expect(out.solarSourcesWithoutForecast).toBe(1);
        expect(out.solarForecastEntryIds).toEqual([]);
    });

    it('counts none missing when every source carries one', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [
                { type: 'solar', stat_energy_from: 'sensor.pv_east', config_entry_solar_forecast: 'entry_east' },
                { type: 'solar', stat_energy_from: 'sensor.pv_west', config_entry_solar_forecast: ['entry_west'] },
            ],
        });
        expect(out.solarSources).toBe(2);
        expect(out.solarSourcesWithoutForecast).toBe(0);
        expect(out.solarForecastEntryIds).toEqual(['entry_east', 'entry_west']);
    });

    it('spots the half-wired dashboard, which draws half a curve', () =>
    {
        //Two arrays, a provider on one of them: the forecast is present but short, which reads as a bad
        //forecast rather than a missing one. This is the case worth naming.
        const out = parseEnergyPrefs({
            energy_sources: [
                { type: 'solar', stat_energy_from: 'sensor.pv_east', config_entry_solar_forecast: 'entry_east' },
                { type: 'solar', stat_energy_from: 'sensor.pv_west' },
            ],
        });
        expect(out.solarSources).toBe(2);
        expect(out.solarSourcesWithoutForecast).toBe(1);
    });

    it('does not count the same provider twice when two sources share it', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [
                { type: 'solar', stat_energy_from: 'sensor.a', config_entry_solar_forecast: 'one' },
                { type: 'solar', stat_energy_from: 'sensor.b', config_entry_solar_forecast: 'one' },
            ],
        });
        expect(out.solarForecastEntryIds).toEqual(['one']);
        expect(out.solarSourcesWithoutForecast).toBe(0);
    });
});


describe('live power is stated once, never summed across shapes', () =>
{
    //A dashboard that carries two of the shapes names the same watts twice, under two different entity ids:
    //a signed net sensor and the from/to pair it is the sum of. Adding them reports double the power.
    it('a grid with a net sensor and its own from/to pair reads the net sensor alone', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:         'grid',
                flow_from:    [{ stat_energy_from: 'sensor.import_kwh' }],
                stat_rate:    'sensor.grid_net_power',
                power_config: { stat_rate_from: 'sensor.grid_in', stat_rate_to: 'sensor.grid_out' },
            }],
        });
        expect(out.gridStatRates).toEqual(['sensor.grid_net_power']);
    });

    it('a battery with both keeps its directional pair, which is the richer reading', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:             'battery',
                stat_energy_from: 'sensor.batt_out',
                stat_energy_to:   'sensor.batt_in',
                stat_rate:        'sensor.batt_net_power',
                power_config:     { stat_rate_from: 'sensor.batt_charge', stat_rate_to: 'sensor.batt_discharge' },
            }],
        });
        expect(out.batteryStatRates).toEqual(['sensor.batt_charge', 'sensor.batt_discharge']);
        expect(out.batteryStatRates).not.toContain('sensor.batt_net_power');
    });

    it('a battery with a net sensor in power_config takes it over the top-level one', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:             'battery',
                stat_energy_from: 'sensor.batt_out',
                stat_energy_to:   'sensor.batt_in',
                stat_rate:        'sensor.batt_top',
                power_config:     { stat_rate: 'sensor.batt_cfg' },
            }],
        });
        expect(out.batteryStatRates).toEqual(['sensor.batt_cfg']);
    });

    it('reads the array only when the source states nothing at its top', () =>
    {
        const both = parseEnergyPrefs({
            energy_sources: [{
                type:      'grid',
                stat_rate: 'sensor.grid_net_power',
                power:     [{ power_config: { stat_rate: 'sensor.grid_from_array' } }],
            }],
        });
        expect(both.gridStatRates).toEqual(['sensor.grid_net_power']);

        const arrayOnly = parseEnergyPrefs({
            energy_sources: [{ type: 'grid', power: [{ power_config: { stat_rate: 'sensor.grid_from_array' } }] }],
        });
        expect(arrayOnly.gridStatRates).toEqual(['sensor.grid_from_array']);
    });

    it('still adds up several entries of the array, which are several meters', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:  'grid',
                power: [
                    { power_config: { stat_rate: 'sensor.meter_a' } },
                    { power_config: { stat_rate: 'sensor.meter_b' } },
                ],
            }],
        });
        expect(out.gridStatRates).toEqual(['sensor.meter_a', 'sensor.meter_b']);
    });

    it('a solar source with both shapes reads one of them', () =>
    {
        const out = parseEnergyPrefs({
            energy_sources: [{
                type:             'solar',
                stat_energy_from: 'sensor.pv_kwh',
                stat_rate:        'sensor.pv_power',
                power_config:     { stat_rate: 'sensor.pv_power_again' },
            }],
        });
        expect(out.solarStatRates).toEqual(['sensor.pv_power']);
    });
});

describe('battery names', () =>
{
    it('name the batteries that report a level, in the order the levels are read', () =>
    {
        //Issue #467: the first battery has no level sensor, so its name slid onto the second one's level.
        const out = parseEnergyPrefs({
            energy_sources: [
                { type: 'battery', name: 'Garage', stat_energy_from: 'sensor.g_out', stat_energy_to: 'sensor.g_in' },
                { type: 'battery', name: 'Victron', stat_energy_from: 'sensor.v_out', stat_energy_to: 'sensor.v_in', stat_soc: 'sensor.z_soc' },
                { type: 'battery', name: 'SMA', stat_energy_from: 'sensor.s_out', stat_energy_to: 'sensor.s_in', stat_soc: 'sensor.a_soc' },
            ],
        } as any);
        expect(out.batteryStatSocs).toEqual(['sensor.z_soc', 'sensor.a_soc']);
        expect(out.batterySocNames).toEqual(['Victron', 'SMA']);
        expect(out.batteryNames).toEqual(['Garage', 'Victron', 'SMA']);
    });
});

describe('prices', () =>
{
    it('left empty in the dashboard are no price, not a price of zero', () =>
    {
        //The unified grid source writes every unset field as null.
        const grid = { type: 'grid', stat_energy_from: 'sensor.in', stat_energy_to: 'sensor.out', stat_cost: null, stat_compensation: null, number_energy_price: null, number_energy_price_export: null };
        const free = parseEnergyPrefs({ energy_sources: [{ ...grid, entity_energy_price: null, entity_energy_price_export: null }] } as any);
        expect([free.gridImportPriceNumbers, free.gridExportPriceNumbers, free.gridStatCosts]).toEqual([[], [], []]);
        const priced = parseEnergyPrefs({ energy_sources: [{ ...grid, entity_energy_price: 'input_number.kwh', number_energy_price_export: 0 }] } as any);
        expect(priced.gridImportPrices).toEqual(['input_number.kwh']);
        expect(priced.gridImportPriceNumbers).toEqual([]);
        expect(priced.gridExportPriceNumbers).toEqual([0]);   //a real zero stays one
    });
});
