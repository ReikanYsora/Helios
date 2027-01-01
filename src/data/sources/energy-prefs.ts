//HA Energy dashboard preferences subscription. All sensors resolve from the dashboard's global settings (no per-card
//entity slots). Subscribed once per card; HA's `energy_preferences_updated` event triggers a fresh fetch.

import type { HassLike } from '../../core/ha-types';
import { HA_DAILY_TOTALS_TTL_MS, DAY_MS } from '../../core/config/constants';
import { callWS } from '../ha-gateway';
import { RequestCache } from '../request-cache';
import { loadDurable, saveDurable } from '../durable-cache';
import { startOfDay } from '../../core/time/timezone';


export interface EnergyDefaults
{
    //Solar live signed power sensors (`stat_rate`). Preferred over cumulative `stat_energy_from` for the live
    //chip: the instantaneous read matches the HA tile to the watt.
    solarStatRates:         string[];
    //Cumulative kWh meters per solar source. Drives the past production series and `produced today`.
    solarStatEnergyFroms:   string[];
    //Grid live signed power sensors (`stat_rate`). Positive -> IMPORT chip, negative -> EXPORT, like HA's live grid tile.
    gridStatRates:          string[];
    //Grid import kWh meters (`stat_energy_from`). Drives scrub past derivation and `imported today`.
    gridStatEnergyFroms:    string[];
    gridStatEnergyTos:      string[]; //Grid export kWh meters (`stat_energy_to`).
    //One entry per grid SOURCE: what it put in the flat lists, so one of them can be told apart as a generator
    //(generator.ts). The generator lists stay empty until the user names it.
    gridSources:              GridSource[];
    generatorName:            string;
    generatorStatRates:       string[];
    generatorStatEnergyFroms: string[];
    //Cost tracking (all optional; empty unless the user configured cost in the Energy dashboard). Import side lives
    //on flow_from, export/compensation on flow_to. Live price = a €/kWh entity (`entity_energy_price`) or a static
    //number (`number_energy_price`); the cumulative money statistics are `stat_cost` (import) / `stat_compensation`
    //(export). The cost chip stays hidden when all of these are empty.
    gridImportPrices:       string[]; //Live import price entities (€/kWh), current value read live.
    gridImportPriceNumbers: number[]; //Static import prices (€/kWh) for flows configured with a fixed price.
    gridExportPrices:       string[]; //Live export/compensation price entities (€/kWh).
    gridExportPriceNumbers: number[]; //Static export prices (€/kWh).
    gridStatCosts:          string[]; //Cumulative import-cost statistics (`stat_cost`), for the durable curve/panel.
    gridStatCompensations:  string[]; //Cumulative export-revenue statistics (`stat_compensation`).
    //Battery live power sensors (`power_config`). After `invertedRateEntities` sign flips: charge positive / discharge negative.
    batteryStatRates:       string[];
    batteryStatEnergyFroms: string[]; //Battery discharge kWh meters (`stat_energy_from`). Drives `discharged today`.
    batteryStatEnergyTos:   string[]; //Battery charge kWh meters (`stat_energy_to`). Drives `charged today`.
    //Battery state-of-charge sensors (`stat_soc`), uniform-averaged across sources (HA Energy has no per-source capacity).
    batteryStatSocs:        string[];
    //The same battery wiring, kept PER SOURCE: each bank's own live power sensor(s) with its own charge / discharge
    //meters. The flat lists above lose that pairing, and the sign guard needs it: a bank's rate is only ever judged
    //against that bank's meters, never against another battery's flow (battery-guard.ts).
    batteryBanks:           { rates: string[]; tos: string[]; froms: string[] }[];
    //Count of battery SOURCES that expose no live-power sensor (`power_config`). >0 means a mixed/energy-only wiring:
    //the live readout then shows nothing rather than a partial sum that silently drops a bank; scrub and curves
    //still net the directional meters.
    batterySourcesWithoutRate: number;
    //Solar SOURCES declared in the dashboard, and how many of them carry no forecast provider
    //(`config_entry_solar_forecast`). A source without one contributes nothing to the forecast curve, and the
    //card has no way to guess it should: the editor's status panel says so rather than leaving a silent gap.
    solarSources: number;
    solarSourcesWithoutForecast: number;
    //Entity ids whose raw value reads opposite to the card's canonical sign (battery: positive = charging, grid:
    //positive = import). HA's conventions: battery `stat_rate` is discharge-positive (flips), grid `stat_rate`
    //import-positive (no flip); directional from/to slots flip on the opposing side. Full mapping in
    //`collectPowerConfigRates`; consumers flip at sample time.
    invertedRateEntities:   string[];
    //Solar-forecast provider config entry ids (`config_entry_solar_forecast`). Each is probed via the
    //`helios_forecast/series` websocket for the richer curve, falling back to HA's generic `energy/solar_forecast`.
    solarForecastEntryIds:  string[];
    //User-given source names from the dashboard settings (first named source per family, '' when none):
    //displayed instead of the entities' friendly names wherever the family is titled.
    gridName:               string;
    batteryName:            string;
    //Per-source battery names (the Energy dashboard `name` field, in source order; '' when unset). Drives the
    //battery detail chart's per-bank labels so a multi-bank install reads its own names, not "Battery N".
    batteryNames:           string[];
    //The same names for the batteries that report a level, parallel to batteryStatSocs.
    batterySocNames:        string[];
    //Individual devices from the dashboard's per-device tracking (`device_consumption`), in dashboard order. NOT part
    //of the source flows above (they are sub-measurements of the home load), kept separately for the monitoring
    //groups so summing them never touches the solar/grid/battery identity.
    devices:                DeviceConsumption[];
}


export interface GridSource
{
    name:         string;
    froms:        string[];
    rates:        string[];
    prices:       string[];
    priceNumbers: number[];
}


//One individual device tracked by the Energy dashboard.
export interface DeviceConsumption
{
    //Cumulative kWh meter (`stat_consumption`), on the same change-series path as the source meters.
    statConsumption: string;
    //Live power sensor (`stat_rate`), '' when the device exposes none.
    statRate:        string;
    //User-given dashboard name, '' when unset (the consumer falls back to the entity's friendly name).
    name:            string;
    //Parent stat this device is nested under (`included_in_stat`), '' when standalone. Parsed and reserved for a
    //future parent-subtraction pass (so a compound device isn't double-counted); no consumer reads it yet.
    includedInStat:  string;
    //Position in the dashboard's device list. HA colours its devices graph by this index
    //(`--graph-color-{index+1}`, else `--color-{(index % 54)+1}`), so the device curves reuse it to match the dashboard.
    index:           number;
}


//The union of every source's recorder energy meter (`change`) ids: solar, grid import/export, generator, battery
//charge/discharge. Sources fetch this union in one call so RequestCache collapses them to a single recorder
//round-trip, then each merges its own ids.
export function unionChangeMeters(d: EnergyDefaults): string[]
{
    return [
        ...d.solarStatEnergyFroms,
        ...d.gridStatEnergyFroms,
        ...d.gridStatEnergyTos,
        ...d.generatorStatEnergyFroms,
        ...d.batteryStatEnergyTos,
        ...d.batteryStatEnergyFroms,
    ];
}


//A new EnergyDefaults literal each call. Array fields must not be aliased across callers, so this returns a
//fresh object rather than a shared constant (see parseEnergyPrefs, which parses into its own copy).
export function freshEnergyDefaults(): EnergyDefaults
{
    return {
        solarStatRates:         [],
        solarStatEnergyFroms:   [],
        gridStatRates:          [],
        gridStatEnergyFroms:    [],
        gridStatEnergyTos:      [],
        gridSources:              [],
        generatorName:            '',
        generatorStatRates:       [],
        generatorStatEnergyFroms: [],
        gridImportPrices:       [],
        gridImportPriceNumbers: [],
        gridExportPrices:       [],
        gridExportPriceNumbers: [],
        gridStatCosts:          [],
        gridStatCompensations:  [],
        batteryStatRates:       [],
        batteryStatEnergyFroms: [],
        batteryStatEnergyTos:   [],
        batteryStatSocs:        [],
        batteryBanks:           [],
        batterySourcesWithoutRate: 0,
        solarSources: 0,
        solarSourcesWithoutForecast: 0,
        invertedRateEntities:   [],
        solarForecastEntryIds:  [],
        gridName:               '',
        batteryName:            '',
        batteryNames:           [],
        batterySocNames:        [],
        devices:                [],
    };
}

export const EMPTY_ENERGY_DEFAULTS: EnergyDefaults = freshEnergyDefaults();


export interface EnergyPrefsHost
{
    readonly hass: HassLike;
    _energyDefaults: EnergyDefaults;
    //True once `fetchEnergyPrefs` lands a parsed snapshot (including the empty "no energy_sources" case), so boot
    //gating stops blocking on a never-arriving prefs payload when no HA Energy dashboard is configured.
    _energyDefaultsLoaded: boolean;
    _energyPrefsUnsub?: (() => void) | undefined;
    requestUpdate(): void;
}


//Fetch HA Energy dashboard prefs into the host's cached snapshot. Idempotent; bails silently when hass is unattached
//or the call fails (RBAC denied, dashboard not configured).
export async function fetchEnergyPrefs(host: EnergyPrefsHost): Promise<void>
{
    if (!host.hass?.callWS)
    {
        return;
    }
    try
    {
        //`energy/info`'s `cost_sensors` is the authoritative energy-meter -> generated-cost-sensor map (the same
        //one HA's own frontend reads): HA suggests `<stat_energy_from>_cost` as the entity_id, but that is only a
        //suggestion, the entity's real identity is a registry id, so a re-registered source meter (integration
        //re-added, device replaced) can leave HA holding `..._cost_2` forever while the clean id sits on a defunct
        //entity. Fetched alongside get_prefs, not blocking on it: a core too old for `energy/info`, or a denied
        //call, degrades to the derive-by-concatenation guess below rather than losing the cost chip's fetch entirely.
        const [prefs, info] = await Promise.all([
            callWS<{
                energy_sources?: Record<string, unknown>[];
                device_consumption?: Record<string, unknown>[];
            }>(host.hass, { type: 'energy/get_prefs' }),
            callWS<{ cost_sensors?: Record<string, string> }>(host.hass, { type: 'energy/info' })
                .catch(() => null),
        ]);
        const next = parseEnergyPrefs(prefs, info?.cost_sensors);
        host._energyDefaults       = next;
        host._energyDefaultsLoaded = true;
        host.requestUpdate();
    }
    catch (_)
    {
        //Subscription stays wired; the next `energy_preferences_updated` push retries. Flip the boot gate anyway so
        //the spinner doesn't block forever on RBAC-denied or older cores lacking energy/get_prefs.
        host._energyDefaultsLoaded = true;
    }
}


//Subscribe so the snapshot stays in sync when the Energy dashboard is edited elsewhere. Falls back to a single fetch
//when the subscribe path is missing (older cores) or the subscription is rejected (a non-admin user: the event
//isn't on core's non-admin allowlist, so `subscribeEvents` rejects Unauthorized for every viewer of a shared
//dashboard who isn't an admin).
export function subscribeEnergyPrefs(host: EnergyPrefsHost): void
{
    if (!host.hass?.connection || host._energyPrefsUnsub)
    {
        return;
    }
    fetchEnergyPrefs(host);
    //A non-admin user can never subscribe to this event (core rejects it outright, not transiently), so skip the
    //round-trip. Only an explicit `false` skips: an absent `is_admin` (older core) must not disable a subscription
    //that could work. The guard is set as a no-op canceller BEFORE bailing: updated() re-calls this whenever the
    //guard is empty and the one-shot fetch above re-renders on landing, so an empty guard means a fetch per render.
    //One fetch per connect is the ceiling.
    if (host.hass.user?.is_admin === false)
    {
        host._energyPrefsUnsub = () => { /* nothing to cancel: no subscription was ever attempted */ };
        return;
    }
    //`subscribeEvents` resolves its UnsubscribeFunc asynchronously. Install a synchronous canceller now so the
    //re-entry guard above holds and a teardown that lands before the promise resolves still unsubscribes once it
    //does; storing the raw promise as the unsub would silently leak the subscription (a promise is not callable).
    let unsub: (() => void) | null = null;
    let live = true;
    host._energyPrefsUnsub = () =>
    {
        live = false;
        unsub?.();
    };
    Promise.resolve(host.hass.connection.subscribeEvents(
        () => fetchEnergyPrefs(host),
        'energy_preferences_updated',
    ))
        .then((fn: () => void) =>
        {
            unsub = fn;
            if (!live)
            {
                fn();
            }
        })
        .catch(() =>
        {
            //Event unsupported on this core, or a non-admin viewer the is_admin check missed: the one-shot fetch
            //already populated the cache. The guard stays SET as a no-op canceller: every hass change re-renders
            //and re-checks it, so a cleared guard would retry the doomed subscription on every render, one
            //rejected-event log line each. One attempt per connect; a real reconnect (unsubscribeEnergyPrefs)
            //re-arms it.
            if (live)
            {
                host._energyPrefsUnsub = () =>
                {
                    live = false;
                };
            }
        });
}


export function unsubscribeEnergyPrefs(host: EnergyPrefsHost): void
{
    if (host._energyPrefsUnsub)
    {
        try
        {
            host._energyPrefsUnsub();
        }
        catch (_)
        {
            /* prefs subscription already gone or unsubscribe threw on teardown */
        }
        host._energyPrefsUnsub = undefined;
    }
}


//Host shape for `refreshHaDailyTotals`. The card writes the slot when the recorder query lands; the timeline tooltip
//prefers it over local integration for today's produced-kWh headline.
export interface HaDailyTotalsHost
{
    readonly hass: HassLike;
    readonly _energyDefaults: EnergyDefaults;
    _haSolarTodayKwh:          number | null;
    requestUpdate(): void;
}


//Module-level cache for the recorder day-totals fetch, keyed by `${localDate}|${sortedStatisticIds}` so cards on one
//dashboard share a round-trip. TTL undershoots the 30s tick so the value survives a refresh window; `inflight`
//dedupes concurrent calls. Process-scoped (cleared on reload).
const _haDailyTotalsCache = new RequestCache<number | null>(HA_DAILY_TOTALS_TTL_MS);


//Sum the `change` field of `recorder/statistics_during_period` over today (local midnight to now) across all
//statistic_ids. Null on empty list, missing callWS, or rejection so callers fall back cleanly. Shared via the cache.
async function fetchTodayKwhChange(host: HaDailyTotalsHost, statisticIds: string[]): Promise<number | null>
{
    if (statisticIds.length === 0)
    {
        return null;
    }
    if (!host.hass?.callWS)
    {
        return null;
    }
    const midnight = startOfDay(new Date());
    const now = new Date();
    //Date stamp in the key so the cached value doesn't outlive its window at midnight rollover.
    const cacheKey = `${midnight.getTime()}|${[...statisticIds].sort().join('|')}`;
    //The date-stamped key also persists today's total durably, so a reload or failure keeps the figure.
    const durableKey = `dt:${cacheKey}`;
    return _haDailyTotalsCache.get(cacheKey, async () =>
    {
        try
        {
            const result = await callWS(host.hass, {
                type:          'recorder/statistics_during_period',
                start_time:    midnight.toISOString(),
                end_time:      now.toISOString(),
                statistic_ids: statisticIds,
                //Day period yields one bucket per statistic; `types: ['change']` is the same recorder delta HA
                //Energy consumes, so the result matches the dashboard tile to the watt-hour.
                period:        'day',
                types:         ['change'],
                //Normalise to kWh (installs may report Wh/MWh); chip + dashboard formatters assume kWh downstream.
                units:         { energy: 'kWh' },
            }) as Record<string, { change?: number | null }[]>;
            let total  = 0;
            let anyHit = false;
            for (const id of statisticIds)
            {
                const buckets = result?.[id];
                if (!Array.isArray(buckets))
                {
                    continue;
                }
                for (const bucket of buckets)
                {
                    const v = typeof bucket?.change === 'number' ? bucket.change : null;
                    if (v === null)
                    {
                        continue;
                    }
                    total += v;
                    anyHit = true;
                }
            }
            if (!anyHit)
            {
                return null;
            }
            saveDurable(durableKey, total);
            return total;
        }
        catch (_)
        {
            //Statistic missing, recorder under load, or RBAC denied: fall back to the durable copy so the
            //chip keeps today's figure instead of blanking.
            return loadDurable<number>(durableKey, DAY_MS);
        }
    });
}




//Refresh today's produced-kWh slot from the recorder. Fired from the card's tick loop; one WS round-trip.
export async function refreshHaDailyTotals(host: HaDailyTotalsHost): Promise<void>
{
    const solar = await fetchTodayKwhChange(host, host._energyDefaults.solarStatEnergyFroms);
    if (solar !== null && solar !== host._haSolarTodayKwh)
    {
        host._haSolarTodayKwh = solar;
        host.requestUpdate();
    }
}


//A static price, NaN when none is set. The dashboard writes an unset price as null, and Number(null) is 0: a home with no
//price at all then paid zero, and one with a price entity carried a second, free tariff beside it.
function priceNumber(v: unknown): number
{
    return v === null || v === undefined || v === '' ? NaN : Number(v);
}

//Parse `energy/get_prefs` into the arrays above. Each source contributes whichever meters the card consumes;
//multi-source installs (split tariffs, separate import/export meters, multi-bank batteries) aggregate by sum at the
//consumer.
//
//Source shapes:
//  - solar:   { type: 'solar', stat_energy_from, stat_rate?, power?, config_entry_solar_forecast? }
//  - grid:    { type: 'grid', stat_energy_from, stat_energy_to?, stat_rate?, power_config?, power? }
//  - battery: { type: 'battery', stat_energy_from, stat_energy_to, stat_soc?, power_config?, power? }
//
//HA has written the live-power slot three ways: a top-level `stat_rate`, a top-level `power_config`, and a `power[]`
//array of entries each carrying their own. All three are read (collectRateSlots) so any encountered config maps
//cleanly, including one written entirely in the newest shape.
export function parseEnergyPrefs(prefs: {
    energy_sources?: Record<string, unknown>[];
    device_consumption?: Record<string, unknown>[];
//`energy/info`'s meter -> generated-cost/compensation-sensor map (see fetchEnergyPrefs). Optional: absent on a
//core too old for the command, or when that fetch failed: the `${meter}_cost` guess below is the fallback.
}, costSensors?: Record<string, string>): EnergyDefaults
{
    const out: EnergyDefaults = freshEnergyDefaults();
    const sources = Array.isArray(prefs?.energy_sources) ? prefs!.energy_sources! : [];

    for (const src of sources)
    {
        if (!src || typeof src !== 'object')
        {
            continue;
        }
        const type = String(src['type'] ?? '').toLowerCase();

        if (type === 'solar')
        {
            pushStrings(src['stat_energy_from'], out.solarStatEnergyFroms);
            //Solar has no sign to flip, so only the entities matter. The `power[]` array is read here too: a
            //dashboard written in the newest shape carries nothing at the top of its source.
            for (const slot of collectRateSlots(src, 'grid'))
            {
                out.solarStatRates.push(slot.entity);
            }
            //Forecast provider config entries on this solar source. May be a string or a list. Counted per
            //SOURCE as well as collected: a dashboard with two arrays and a provider on only one of them draws
            //half a forecast, which looks like a bad forecast rather than a missing one.
            out.solarSources += 1;
            const fc = src['config_entry_solar_forecast'];
            let onThisSource = 0;
            if (Array.isArray(fc))
            {
                for (const id of fc)
                {
                    if (typeof id === 'string' && id.trim() !== '')
                    {
                        onThisSource += 1;
                        if (!out.solarForecastEntryIds.includes(id.trim()))
                        {
                            out.solarForecastEntryIds.push(id.trim());
                        }
                    }
                }
            }
            else if (typeof fc === 'string' && fc.trim() !== '')
            {
                onThisSource += 1;
                if (!out.solarForecastEntryIds.includes(fc.trim()))
                {
                    out.solarForecastEntryIds.push(fc.trim());
                }
            }
            if (onThisSource === 0)
            {
                out.solarSourcesWithoutForecast += 1;
            }
        }
        else if (type === 'grid')
        {
            const own: GridSource = { name: pickFirstString(src['name']) ?? '', froms: [], rates: [], prices: [], priceNumbers: [] };
            out.gridSources.push(own);
            if (!out.gridName)
            {
                out.gridName = own.name;
            }
            //Import + export meters come either flat on the source (the simplified/mock shape) or - in a real HA
            //dashboard - as `flow_from[]` / `flow_to[]` arrays (multi-tariff, several meters). Collect ALL of them so
            //the aggregate sums every meter, not just the first.
            pushStrings(src['stat_energy_from'], own.froms);
            pushStrings(src['stat_energy_to'], out.gridStatEnergyTos);
            for (const f of asRecordArray(src['flow_from']))
            {
                pushStrings(f['stat_energy_from'], own.froms);
            }
            pushStrings(own.froms, out.gridStatEnergyFroms);
            for (const f of asRecordArray(src['flow_to']))
            {
                pushStrings(f['stat_energy_to'], out.gridStatEnergyTos);
            }
            //Cost tracking (optional). HA's real multi-tariff shape carries the price + cost stat INSIDE each flow
            //item; the simplified/single shape carries them top-level. Read both so any config maps; all empty when
            //no cost is tracked (the cost chip then stays hidden). Import price/cost live on flow_from + top-level;
            //export compensation on flow_to (top-level entity_energy_price is the IMPORT price, never read as export).
            //Import flows: price (entity/number) + cost statistic. When no explicit `stat_cost` is set, prefer
            //`energy/info`'s cost_sensors map (the exact entity HA actually created); only guess the
            //`<stat_energy_from>_cost` suggestion when that map has nothing for this meter (older core, failed
            //fetch, or a genuinely never-created sensor - the recorder fetch is graceful either way if it's wrong).
            for (const f of [src, ...asRecordArray(src['flow_from'])])
            {
                const meter = pickFirstString(f['stat_energy_from']);
                const p = pickFirstString(f['entity_energy_price']);
                const n = priceNumber(f['number_energy_price']);
                const hasPrice = !!p || Number.isFinite(n);
                //Deduped: a dual-tariff grid's flows commonly share the SAME price entity (one live rate covering
                //every tariff), which is not a multi-tariff price set at all: singlePrice (cost.ts) only bails to
                //the cost-statistic path on a genuine multiple, so a repeat here must not count as one.
                if (p)
                {
                    pushStrings(p, own.prices);
                    pushStrings(p, out.gridImportPrices);
                }
                if (Number.isFinite(n))
                {
                    own.priceNumbers.push(n);
                    out.gridImportPriceNumbers.push(n);
                }
                const explicit = pickFirstString(f['stat_cost']);
                if (explicit)
                {
                    out.gridStatCosts.push(explicit);
                }
                else if (hasPrice && meter)
                {
                    out.gridStatCosts.push(costSensors?.[meter] ?? `${meter}_cost`);
                }
            }
            //Export flows: compensation statistic (explicit, else energy/info's cost_sensors map, else HA's auto
            //`<stat_energy_to>_compensation` guess) + the export price (its own `_export` fields, never the import
            //price).
            for (const f of [src, ...asRecordArray(src['flow_to'])])
            {
                const meter = pickFirstString(f['stat_energy_to']);
                const explicit = pickFirstString(f['stat_compensation']);
                if (explicit)
                {
                    out.gridStatCompensations.push(explicit);
                }
                else if (meter)
                {
                    out.gridStatCompensations.push(costSensors?.[meter] ?? `${meter}_compensation`);
                }
                const p = pickFirstString(f['entity_energy_price_export']);
                const n = priceNumber(f['number_energy_price_export']);
                if (p)
                {
                    pushStrings(p, out.gridExportPrices);
                }
                if (Number.isFinite(n))
                {
                    out.gridExportPriceNumbers.push(n);
                }
            }
            for (const slot of collectRateSlots(src, 'grid'))
            {
                own.rates.push(slot.entity);
                out.gridStatRates.push(slot.entity);
                if (slot.inverted)
                {
                    out.invertedRateEntities.push(slot.entity);
                }
            }
        }
        else if (type === 'battery')
        {
            const battName = pickFirstString(src['name']) ?? '';
            //Per-source name, in battery-source order, for the detail chart's per-bank labels.
            out.batteryNames.push(battName);
            if (!out.batteryName)
            {
                out.batteryName = battName;
            }
            pushStrings(src['stat_energy_from'], out.batteryStatEnergyFroms);
            pushStrings(src['stat_energy_to'], out.batteryStatEnergyTos);
            const bank: { rates: string[]; tos: string[]; froms: string[] } = { rates: [], tos: [], froms: [] };
            pushStrings(src['stat_energy_to'], bank.tos);
            pushStrings(src['stat_energy_from'], bank.froms);
            const soc = pickFirstString(src['stat_soc']);
            if (soc)
            {
                out.batteryStatSocs.push(soc);
                out.batterySocNames.push(battName);
            }
            //Battery live power: prefer the `power_config` rate slots; a source with none falls back to its
            //top-level `stat_rate` (the common HA battery config, a net-power sensor). Only a source with NEITHER
            //counts as rate-less, which hides the live power readout (batterySourcesWithoutRate).
            //Every shape, the `power[]` array included: a battery wired in the newest Energy format carries
            //nothing at the top of its source, and counting it as rate-less hides the live readout.
            const batteryRates = collectRateSlots(src, 'battery');
            if (batteryRates.length > 0)
            {
                for (const slot of batteryRates)
                {
                    //HA's battery rate is discharge-positive; flip it to the card's charge-positive convention.
                    out.batteryStatRates.push(slot.entity);
                    bank.rates.push(slot.entity);
                    if (slot.inverted)
                    {
                        out.invertedRateEntities.push(slot.entity);
                    }
                }
            }
            else
            {
                out.batterySourcesWithoutRate += 1;
            }
            out.batteryBanks.push(bank);
        }
    }

    //Individual devices tracked by the dashboard (`device_consumption`, electricity only; water is ignored). Keep the
    //raw index so the colour matches HA's per-index devices-graph palette; skip only malformed rows with no meter.
    const devices = Array.isArray(prefs?.device_consumption) ? prefs!.device_consumption! : [];
    devices.forEach((dev, index) =>
    {
        if (!dev || typeof dev !== 'object')
        {
            return;
        }
        const row  = dev as Record<string, unknown>;
        const stat = pickFirstString(row['stat_consumption']);
        if (!stat)
        {
            return;
        }
        out.devices.push({
            statConsumption: stat,
            statRate:        pickFirstString(row['stat_rate']) ?? '',
            name:            pickFirstString(row['name']) ?? '',
            includedInStat:  pickFirstString(row['included_in_stat']) ?? '',
            index,
        });
    });

    return out;
}


//Collect every live-power entity in a `power_config` block with the sign flip its slot needs for the card's canonical
//convention (battery: positive = charging, grid: positive = import). Slot semantics mirror HA's dialog copy:
//  - `stat_rate` ("Standard"): one signed net sensor. Grid positive = import (matches). Battery positive = discharge (flip).
//  - `stat_rate_inverted` ("Inverted"): mirror. Grid positive = export (flip). Battery positive = charge (no flip).
//  - `stat_rate_from`: unsigned from the source (battery discharge -> negative / grid import -> positive).
//  - `stat_rate_to`: unsigned to the source (battery charge -> positive / grid export -> negative).
//A source can carry both directional slots (separate charge/discharge wattmeters), so every populated slot lands in
//the list and the consumer sums them; reading only one would show 0W or the wrong sign.
function collectPowerConfigRates(raw: unknown, flavor: 'grid' | 'battery'): { entity: string; inverted: boolean }[]
{
    if (!raw || typeof raw !== 'object')
    {
        return [];
    }
    const pc  = raw as Record<string, unknown>;
    const out: { entity: string; inverted: boolean }[] = [];
    //Net slots first, exclusive of the directional pair: a signed net sensor already carries both directions, so
    //summing it with from/to would double-count.
    const direct = pickFirstString(pc['stat_rate']);
    if (direct)
    {
        out.push({ entity: direct, inverted: flavor === 'battery' });
    }
    const flipped = pickFirstString(pc['stat_rate_inverted']);
    if (flipped)
    {
        out.push({ entity: flipped, inverted: flavor === 'grid' });
    }
    if (out.length > 0)
    {
        return out;
    }
    const fromEntity = pickFirstString(pc['stat_rate_from']);
    if (fromEntity)
    {
        out.push({ entity: fromEntity, inverted: flavor === 'battery' });
    }
    const toEntity = pickFirstString(pc['stat_rate_to']);
    if (toEntity)
    {
        out.push({ entity: toEntity, inverted: flavor === 'grid' });
    }
    return out;
}


//Every live-power slot a source carries, whatever shape the core wrote it in. HA has used three over time:
//the slot at the top of the source (`stat_rate`), a `power_config` block, and, from the Energy dashboard's
//power rework, a `power[]` array whose entries each hold their own of both.
//
//The shapes are ALTERNATIVES, never additions. A source states its live power once, and a dashboard carrying
//two of them names that one power twice, often under two different entity ids: a signed net sensor at the top
//and its from/to pair in `power_config` are the same watts written two ways. Summing them reports double what
//is flowing. So this is a first-match cascade, in the order each family has always had: a battery's
//directional pair is the richer reading and comes before its net sensor, while a grid states its net sensor
//first, which is the one Home Assistant's own tile shows. The array is read last, and is the whole of what a
//config written entirely in the newest shape carries.
function rateCascade(level: Record<string, unknown>, flavor: 'grid' | 'battery'): { entity: string; inverted: boolean }[]
{
    const direct = pickFirstString(level['stat_rate']);
    const top = direct ? [{ entity: direct, inverted: flavor === 'battery' }] : [];
    const block = collectPowerConfigRates(level['power_config'], flavor);
    if (flavor === 'battery')
    {
        return block.length > 0 ? block : top;
    }
    return top.length > 0 ? top : block;
}


function collectRateSlots(src: Record<string, unknown>, flavor: 'grid' | 'battery'): { entity: string; inverted: boolean }[]
{
    const stated = rateCascade(src, flavor);
    if (stated.length > 0)
    {
        return stated;
    }
    //Nothing at the top of the source: the config is written in the newest shape alone. Each entry of the
    //array is a meter in its own right, so several of them do add up, de-duped because an entry repeats its
    //own entity at both of its levels.
    const out: { entity: string; inverted: boolean }[] = [];
    for (const entry of asRecordArray(src['power']))
    {
        for (const slot of rateCascade(entry, flavor))
        {
            if (!out.some((seen) => seen.entity === slot.entity))
            {
                out.push(slot);
            }
        }
    }
    return out;
}


//Push every non-empty string found in `v` (a string or a nested array) into `arr`, de-duped. Used to collect ALL
//meters for a source (multi-tariff grids expose several under `flow_from`/`flow_to`), not just the first.
function pushStrings(v: unknown, arr: string[]): void
{
    if (typeof v === 'string' && v.trim() !== '')
    {
        const s = v.trim();
        if (!arr.includes(s))
        {
            arr.push(s);
        }
    }
    else if (Array.isArray(v))
    {
        for (const item of v)
        {
            pushStrings(item, arr);
        }
    }
}

const asRecordArray = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? v.filter((e): e is Record<string, unknown> => !!e && typeof e === 'object') : [];

function pickFirstString(v: unknown): string | null
{
    if (typeof v === 'string' && v.trim() !== '')
    {
        return v.trim();
    }
    if (Array.isArray(v))
    {
        for (const item of v)
        {
            if (typeof item === 'string' && item.trim() !== '')
            {
                return item.trim();
            }
        }
    }
    return null;
}
