//Generator readout. Home Assistant has no generator source: people declare theirs as a second grid source, which keeps
//the Energy dashboard's balance right but reads as power bought. 'generator-source' says which one it is, and that source
//leaves the grid family for its own: chip, lead, curve and share of the home's balance. Same rules as every family: the
//past comes from the meter's recorder `change` series, live is the power sensor or nothing.

import type { HassLike } from '../../core/ha-types';
import type { HeliosConfig } from '../../core/config/helios-config';
import { generatorSource } from '../../core/config/helios-config';
import { localMidnightMinusDays } from '../../core/time/timezone';
import { sumLiveWatts, type KeyedFetch } from '../source-fetch';
import { unionChangeMeters, type EnergyDefaults } from './energy-prefs';
import { changeRefreshAnchorMs, fetchChangeById, mergeChangeSeries, type ChangeBucket, type StatPeriod } from './energy-stats';

export interface GeneratorHost
{
    readonly hass:              HassLike;
    readonly _energyDefaults:   EnergyDefaults;
    readonly _periodPastDays:   number;
    readonly _storeFetchPeriod: StatPeriod;
    //Live power in W, null without a live sensor.
    _generatorValue:        number | null;
    _generatorChangeSeries: ChangeBucket[] | null;
    _generatorFetch:        KeyedFetch;
    requestUpdate(): void;
}

const unique = <T>(list: T[]): T[] => [...new Set(list)];

//The dashboard's wiring with the chosen grid source moved to the generator family. Worked out from `gridSources`, so it can
//be applied again after the option changes, or undone. Returns the same object when there is nothing to move.
//The source's cost statistic stays with the others: fuel is money the home spent. Its price does not, since the live
//cost multiplies a price by what the grid delivers.
export function withGenerator(d: EnergyDefaults, config: HeliosConfig | undefined): EnergyDefaults
{
    const id  = generatorSource(config);
    const gen = id ? d.gridSources.find((s) => s.froms.includes(id)) : undefined;
    if ((gen?.froms ?? []).join() === d.generatorStatEnergyFroms.join())
    {
        return d;
    }
    const grid = d.gridSources.filter((s) => s !== gen);
    return {
        ...d,
        gridName:                 grid.find((s) => s.name)?.name ?? '',
        gridStatRates:            grid.flatMap((s) => s.rates),
        gridStatEnergyFroms:      unique(grid.flatMap((s) => s.froms)),
        gridImportPrices:         unique(grid.flatMap((s) => s.prices)),
        gridImportPriceNumbers:   grid.flatMap((s) => s.priceNumbers),
        generatorName:            gen?.name ?? '',
        generatorStatRates:       gen?.rates ?? [],
        generatorStatEnergyFroms: gen?.froms ?? [],
    };
}

export function refreshGenerator(host: GeneratorHost): void
{
    const d = host._energyDefaults;
    const { watts, any } = sumLiveWatts(host.hass, d.generatorStatRates, d.invertedRateEntities);
    const live = any ? Math.max(0, watts) : null;
    if (host._generatorValue !== live)
    {
        host._generatorValue = live;
    }

    const ids = d.generatorStatEnergyFroms;
    if (ids.length === 0)
    {
        if (host._generatorChangeSeries !== null)
        {
            host._generatorChangeSeries = null;
        }
        host._generatorFetch.reset();
        return;
    }
    //The same union the other families ask for, so the recorder is read once for all of them.
    const startMs = localMidnightMinusDays(host._periodPastDays);
    const endMs   = changeRefreshAnchorMs();
    const union   = [...unionChangeMeters(d)].sort();
    host._generatorFetch.run(`${ids.join(',')}|${union.join(',')}|${startMs}|${endMs}`, () =>
        fetchChangeById(host.hass, union, startMs, endMs, host._storeFetchPeriod).then((byId) =>
        {
            const series = byId === null ? null : mergeChangeSeries(byId, ids);
            //The option may have been cleared while the recorder answered.
            if (series !== null && host._energyDefaults.generatorStatEnergyFroms.join() === ids.join())
            {
                host._generatorChangeSeries = series;
                host.requestUpdate();
            }
        }));
}
