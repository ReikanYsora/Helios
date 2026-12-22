//Shared energy-statistics layer. Every past energy series (production, grid import/export, battery charge/discharge)
//is sourced like the HA Energy dashboard: the recorder's pre-computed `change` metric, never client-side
//differentiation of raw counter states.
//
//`recorder/statistics_during_period` with `types: ['change']` returns the recorder's energy delta per statistic per
//bucket, handling natively: total_increasing resets (no negative/absurd spike), total+last_reset boundaries, and
//unit conversion (`units: { energy: 'kWh' }` normalises Wh/kWh/MWh server-side). The only math here is
//kWh-per-bucket / bucket-duration = average watts, so where HA has a number the card shows the same number.

import type { HassLike } from '../../core/ha-types';
import { CHANGE_REFRESH_MS, COARSE_PROBE_MS, COARSE_MAX_SPREAD_BUCKETS, HOUR_MS, DAY_MS } from '../../core/config/constants';
import { callWS } from '../ha-gateway';
import { RequestCache } from '../request-cache';
import { loadDurable, saveDurable, loadDurableSeries, saveDurableSeries } from '../durable-cache';
import { warnOnce } from '../log';


//"Now" rounded down to the refresh boundary: the single anchor every fetch gate folds into its key (battery/grid also
//pass it as fetch end). One helper so call sites can't drift and every card shares one cache entry per interval.
export function changeRefreshAnchorMs(): number
{
    return Math.floor(Date.now() / CHANGE_REFRESH_MS) * CHANGE_REFRESH_MS;
}


//One recorder change bucket: energy delta in kWh over [startMs, endMs), already reset-corrected and unit-normalised.
export interface ChangeBucket
{
    startMs: number;
    endMs:   number;
    kwh:     number;
}


//Recorder statistics period, derived per timeline mode from the store cadence (modeFetchPeriod) so every store
//bucket holds whole recorder buckets. 5 min is the finest period HA offers.
export type StatPeriod = '5minute' | 'hour' | 'day';


//Module-level cache shared across every card so an N-card dashboard hits the recorder once per (window | period |
//statIds) tuple. TTL undershoots CHANGE_REFRESH_MS so all cards within one re-arm interval share one hit, and the
//rounded end anchor guarantees nobody is served data older than one interval. Inflight dedups races. The TTL prune
//matters here: re-arm retires a key every CHANGE_REFRESH_MS, so without eviction the map would gain a parsed-bucket
//entry per series per minute for the page's lifetime.
const _cache = new RequestCache<Record<string, ChangeBucket[]> | null>(CHANGE_REFRESH_MS - 5_000);

export function clearEnergyStatsCache(): void
{
    _cache.clear();
}


//Fetch the recorder `change` buckets for a set of statistic ids over [startMs, endMs] at the given period,
//returned PER ID (not summed) in one WS call. Sources request the same union of ids + window, so RequestCache
//collapses their calls to a single recorder round-trip; each source then merges its own ids. Null on empty
//ids, no hass, or rejection (falling back to the durable copy) so callers keep their previous series.
export async function fetchChangeById(
    hass:         HassLike,
    statisticIds: string[],
    startMs:      number,
    endMs:        number,
    period:       StatPeriod = '5minute',
): Promise<Record<string, ChangeBucket[]> | null>
{
    if (statisticIds.length === 0)
    {
        return null;
    }
    if (!hass?.callWS)
    {
        return null;
    }
    if (endMs <= startMs)
    {
        return null;
    }

    const sorted     = [...statisticIds].sort();
    const cacheKey   = `${period}|${startMs}|${endMs}|${sorted.join('|')}`;
    //Stable key for the durable copy: floor the span to whole DAYS so it identifies the view (period + window days
    //+ ids) without rotating as the live end advances through the day. A reload restores the last buckets for this
    //view instead of blanking, then a fresh fetch replaces it.
    const durableKey = `cbid:${period}|${Math.floor((endMs - startMs) / DAY_MS)}|${sorted.join('|')}`;
    return _cache.get(cacheKey, async () =>
    {
        try
        {
            const result = await callWS(hass, {
                type:          'recorder/statistics_during_period',
                start_time:    new Date(startMs).toISOString(),
                end_time:      new Date(endMs).toISOString(),
                statistic_ids: statisticIds,
                period,
                types:         ['change'],
                units:         { energy: 'kWh' },
            }) as Record<string, { start?: unknown; end?: unknown; change?: number | null }[]>;

            //Parse each id's buckets independently (no cross-id sum): callers merge only the ids they need.
            const byId: Record<string, ChangeBucket[]> = {};
            let anyHit = false;
            for (const id of statisticIds)
            {
                const buckets = result?.[id];
                if (!Array.isArray(buckets))
                {
                    continue;
                }
                const parsed: ChangeBucket[] = [];
                for (const b of buckets)
                {
                    const startBoundary = parseStatBoundary(b?.start);
                    if (startBoundary === null)
                    {
                        continue;
                    }
                    const kwh = typeof b?.change === 'number' ? b.change : null;
                    if (kwh === null || !Number.isFinite(kwh))
                    {
                        continue;
                    }
                    const endBoundary = parseStatBoundary(b?.end) ?? (startBoundary + periodMs(period));
                    parsed.push({ startMs: startBoundary, endMs: endBoundary, kwh });
                    anyHit = true;
                }
                if (parsed.length > 0)
                {
                    byId[id] = parsed;
                }
            }
            if (!anyHit)
            {
                return null;
            }
            saveDurable(durableKey, byId);
            return byId;
        }
        catch (_)
        {
            //A rejected fetch (timeout, recorder stall, HA restart) falls back to the durable copy so the
            //curves survive instead of blanking; a fresh fetch replaces it on the next refresh.
            warnOnce('recorder-change', 'recorder change fetch failed; showing cached data until it recovers');
            return loadDurable<Record<string, ChangeBucket[]>>(durableKey, DAY_MS);
        }
    });
}


//Merge the given ids' buckets (from fetchChangeById) into one series keyed on bucket start. Same-period ids
//share bucket starts so the merge is a clean per-bucket sum; misaligned ids accumulate into the nearest start
//key. Null when none of the ids carry a bucket, so the caller keeps its previous series.
export function mergeChangeSeries(byId: Record<string, ChangeBucket[]>, ids: string[]): ChangeBucket[] | null
{
    const merged = new Map<number, ChangeBucket>();
    let anyHit = false;
    for (const id of ids)
    {
        const buckets = byId[id];
        if (!buckets)
        {
            continue;
        }
        for (const b of buckets)
        {
            const existing = merged.get(b.startMs);
            if (existing)
            {
                existing.kwh += b.kwh;
            }
            else
            {
                merged.set(b.startMs, { startMs: b.startMs, endMs: b.endMs, kwh: b.kwh });
            }
            anyHit = true;
        }
    }
    if (!anyHit)
    {
        return null;
    }
    return [...merged.values()].sort((a, b) => a.startMs - b.startMs);
}

//Per-source view of the same fetched result: each id's own buckets, in the given ids order (config order). Only the
//ids the recorder returned buckets for land in the map, so a source with no data drops out instead of a null curve.
//Shared by pv/grid/battery to split their aggregate into per-source curves without a second fetch.
export function extractPerEntity(byId: Record<string, ChangeBucket[]>, ids: string[]): Map<string, ChangeBucket[]>
{
    const out = new Map<string, ChangeBucket[]>();
    for (const id of ids)
    {
        const buckets = byId[id];
        if (buckets)
        {
            out.set(id, buckets);
        }
    }
    return out;
}






//A change bucket whose magnitude exceeds this multiple of the reference quantile is a meter reset/rollover
//artefact, not real flow. Single source of the outlier rule for every change-series consumer (store curves
//and the period aggregation).
const OUTLIER_CAP_FACTOR = 20;
//Reference quantile for the cap. The 90th percentile, NOT the median: a summer production day carries a long
//twilight tail of tiny non-zero buckets that drags the median far below the midday peak, and a median-based
//cap then rejects the whole top of a genuine bell (the curve flat-lines at the cap through interpolation).
//A real reset spike (a lifetime total dumped into one bucket) still exceeds 20x the p90 by orders of magnitude.
const OUTLIER_CAP_QUANTILE = 0.9;

//kWh magnitude above which a change bucket is rejected as a reset/rollover spike (the whole accumulated total
//dumped into one bucket). Infinity when there's nothing to compare against.
export function outlierCapKwh(buckets: ChangeBucket[] | null): number
{
    if (!buckets)
    {
        return Infinity;
    }
    const mags = buckets.map(b => Math.abs(b.kwh)).filter(k => isFinite(k) && k > 0).sort((a, b) => a - b);
    if (!mags.length)
    {
        return Infinity;
    }
    const idx = Math.min(mags.length - 1, Math.floor(mags.length * OUTLIER_CAP_QUANTILE));
    return mags[idx] * OUTLIER_CAP_FACTOR;
}

//Floor the reconstructed power to the meter's real report cadence, on the binned per-bucket energy (sums/hit). A
//meter that reports its cumulative energy less often than a store bucket lands each delta in one bucket and leaves 0
//in the buckets between reports; dividing that lump by the (shorter) bucket then reads an average power ABOVE what
//the site actually produced (a 2.5 kW-capped array can plot >2.5 kW), and draws a sawtooth. So spread each report
//back over the interval since the previous report, its true accumulation window: no bucket can then hold more than
//one interval's energy, so no bucket over-reads. Capped so a long genuine gap (overnight before the first daytime
//reading) is never smeared. Energy-conserving (each report's total is unchanged, so totals still match the Energy
//dashboard) and inert for dense meters (consecutive reports are one bucket apart, so span 1 leaves the value as-is).
function smoothCoarseReports(sums: number[], hit: boolean[]): void
{
    const reports: number[] = [];
    for (let i = 0; i < sums.length; i++)
    {
        if (hit[i] && sums[i] !== 0)
        {
            reports.push(i);
        }
    }
    //Need two reports to know an interval; a lone spike (fully intermittent flow) is left untouched.
    if (reports.length < 2)
    {
        return;
    }
    //The first report keeps its own bucket (its accumulation start is unknown, so it is never spread backward);
    //every later report spreads over the capped gap to its predecessor. span <= gap means a report's range never
    //reaches the previous report, so the in-place writes never collide and genuine-gap buckets keep their zero.
    let prev = reports[0];
    for (let r = 1; r < reports.length; r++)
    {
        const i     = reports[r];
        const span  = Math.min(i - prev, COARSE_MAX_SPREAD_BUCKETS);
        const start = i - span + 1;
        const share = sums[i] / span;
        for (let j = start; j <= i; j++)
        {
            sums[j] = share;
            hit[j]  = true;
        }
        prev = i;
    }
}


//How far the measurements reach: the latest end of any committed bucket, never past now. The recorder closes a bucket
//some minutes after the fact, so "until now" and "until the last reading" are different instants, and everything
//between the two is unknown rather than zero. Now itself when nothing has been fetched.
export function measuredEndMs(series: readonly (ChangeBucket[] | null | undefined)[], nowMs: number): number
{
    let end = -Infinity;
    for (const buckets of series)
    {
        for (const b of buckets ?? [])
        {
            if (b.startMs < nowMs && b.endMs > end)
            {
                end = b.endMs;
            }
        }
    }
    return Number.isFinite(end) ? Math.min(end, nowMs) : nowMs;
}


//Project a change series onto the unified-store bucket grid as average watts: per store bucket, sum the kWh of every
//source bucket starting inside it, then W = kWh * 1000 / bucket-duration-hours. Store buckets are always >= the
//source period, so each contains whole source buckets and the conversion is exact. A coarse-reporting meter is then
//smoothed (smoothCoarseReports) so it does not sawtooth. Empty buckets stay null (caller interpolates the past);
//future buckets (start >= nowMs) stay null for the forecast.
export function changeSeriesToWatts(
    buckets:      ChangeBucket[] | null,
    storeStartMs: number,
    stepMs:       number,
    bucketsTotal: number,
    nowMs:        number,
): (number | null)[]
{
    const out = new Array<number | null>(bucketsTotal).fill(null);
    if (!buckets || buckets.length === 0)
    {
        return out;
    }
    const cap  = outlierCapKwh(buckets);
    const sums = new Array<number>(bucketsTotal).fill(0);
    const hit  = new Array<boolean>(bucketsTotal).fill(false);
    for (const b of buckets)
    {
        if (b.startMs < storeStartMs || b.startMs >= nowMs)
        {
            continue;
        }
        if (Math.abs(b.kwh) > cap)
        {
            continue;
        }   //drop a reset/rollover spike
        const idx = Math.floor((b.startMs - storeStartMs) / stepMs);
        if (idx < 0 || idx >= bucketsTotal)
        {
            continue;
        }
        sums[idx] += b.kwh;
        hit[idx]   = true;
    }
    smoothCoarseReports(sums, hit);
    const stepH = stepMs / HOUR_MS;
    //The bucket the readings stop in holds only what the recorder has committed so far. Spread over its whole length
    //that reads as the power halving, then diving to nothing, right where the eye is (issue #457): it is averaged over
    //the part really measured instead. Energy consumers walk that same part (UnifiedDataStore.measuredEndMs).
    const measuredEnd = measuredEndMs([buckets], nowMs);
    const endIdx      = Math.floor((measuredEnd - storeStartMs) / stepMs);
    for (let i = 0; i < bucketsTotal; i++)
    {
        if (!hit[i])
        {
            continue;
        }
        //Negative net (battery discharge, or a small negative recorder change) is preserved; the caller floors if
        //needed (production/grid at zero, battery keeps the sign).
        const doneMs = i === endIdx ? measuredEnd - (storeStartMs + i * stepMs) : stepMs;
        out[i] = (sums[i] * 1000) / (doneMs > 0 && doneMs < stepMs ? doneMs / HOUR_MS : stepH);
    }
    return out;
}


//Energy and covered time over the buckets overlapping [loMs, hiMs), pro-rating the ones that straddle an edge.
//`total` counts the buckets reached, so a caller can tell an empty window from a window of zeroes.
function probeChangeWindow(buckets: ChangeBucket[], loMs: number, hiMs: number): { kwh: number; ms: number; total: number }
{
    let kwh   = 0;
    let ms    = 0;
    let total = 0;
    for (const b of buckets)
    {
        if (b.endMs <= loMs || b.startMs >= hiMs)
        {
            continue;
        }
        const span = b.endMs - b.startMs;
        if (span <= 0)
        {
            continue;
        }
        const ov = Math.min(b.endMs, hiMs) - Math.max(b.startMs, loMs);
        if (ov <= 0)
        {
            continue;
        }
        kwh += b.kwh * (ov / span);
        ms  += ov;
        total++;
    }
    return { kwh, ms, total };
}


//Average watts at an arbitrary past instant, for every scrubbed readout. The value is the average over a window
//centred on tMs, never the single bucket holding it: a counter that advances in coarse steps (a Linky index
//ticking every 0.1 kWh) lands a whole step in one bucket and nothing in the next, so its own bucket reads zero
//while the house is drawing a kilowatt. The window also puts every readout of one frame on the same span, which
//is what lets the chips of a scrubbed scene add up. Null only when no bucket covers the window (future scrub,
//gap before the data starts); a window of genuine zeroes reads 0 W.
export function wattsAtFromChangeSeries(
    buckets: ChangeBucket[] | null,
    tMs:     number,
): number | null
{
    if (!buckets || buckets.length === 0)
    {
        return null;
    }
    const half  = COARSE_PROBE_MS / 2;
    const probe = probeChangeWindow(buckets, tMs - half, tMs + half);
    if (probe.total === 0)
    {
        return null;
    }
    return probe.ms > 0 ? Math.max(0, (probe.kwh * 1000) / (probe.ms / HOUR_MS)) : 0;
}


//Sum the recorder `change` over a single calendar day [dayStartMs, dayEndMs). Buckets are keyed on start, so this
//returns the exact kWh the recorder attributes to the day (matching HA Energy's daily total), with no curve
//integration or gap interpolation (which drifts integrated totals a percent or two above HA). Null when no bucket
//falls in the day so the caller can hide/fall back instead of showing a phantom zero.
export function sumChangeForDay(
    buckets:    ChangeBucket[] | null,
    dayStartMs: number,
    dayEndMs:   number,
): number | null
{
    if (!buckets || buckets.length === 0)
    {
        return null;
    }
    let sum    = 0;
    let anyHit = false;
    for (const b of buckets)
    {
        if (b.startMs < dayStartMs || b.startMs >= dayEndMs)
        {
            continue;
        }
        sum   += b.kwh;
        anyHit = true;
    }
    return anyHit ? sum : null;
}


function periodMs(period: StatPeriod): number
{
    if (period === '5minute')
    {
        return 5 * 60_000;
    }
    if (period === 'hour')
    {
        return HOUR_MS;
    }
    return DAY_MS;
}


//Parse a statistics bucket boundary: modern cores serve epoch ms (number), older ones ISO strings; accept both.
export function parseStatBoundary(raw: unknown): number | null
{
    if (typeof raw === 'number' && Number.isFinite(raw))
    {
        return raw;
    }
    if (typeof raw === 'string')
    {
        const ms = Date.parse(raw);
        return Number.isNaN(ms) ? null : ms;
    }
    return null;
}

//Looser variant for the raw-stats parsers (battery/irradiance), where the payload has also carried numeric seconds
//and numeric-string epochs across HA releases: a number under 1e12 is read as seconds (x1000), a numeric string the
//same, anything else falls back to Date.parse. Kept separate from parseStatBoundary so the strict change-series path
//never second-guesses a real millisecond value.
export function parseStatBoundaryLoose(raw: unknown): number | null
{
    if (raw === null || raw === undefined)
    {
        return null;
    }
    if (typeof raw === 'number')
    {
        return raw > 1e12 ? raw : raw * 1000;
    }
    if (typeof raw === 'string')
    {
        const asNum = Number(raw);
        if (Number.isFinite(asNum) && asNum > 1e9)
        {
            return asNum > 1e12 ? asNum : asNum * 1000;
        }
        const t = new Date(raw).getTime();
        return isFinite(t) ? t : null;
    }
    return null;
}


//Parallel times[]/values[] series, the shape every per-entity raw-history / stats parser below returns.
export interface RawSeries
{
    times:  Date[];
    values: number[];
}


//Shared raw-history parser for `history/history_during_period` (battery/weather-override/irradiance): tolerates the
//compact `s`/`lu`/`lc` and verbose `state`/`last_updated`/`last_changed` shapes, drops unavailable/unknown/empty
//samples, and falls back to the previous sample's timestamp when a payload omits one entirely (HA compaction can
//drop it on consecutive identical states). `toValue` derives the caller's numeric reading from the raw state
//string (its own clamping/unit conversion); null skips the sample.
export function parseRawHistorySeries(
    arr:     any[],
    toValue: (rawState: string) => number | null,
): RawSeries
{
    const times:  Date[]   = [];
    const values: number[] = [];
    let lastTsMs: number | null = null;

    for (const item of arr ?? [])
    {
        const sRaw = item?.s ?? item?.state;
        if (sRaw === null || sRaw === undefined || sRaw === 'unavailable' || sRaw === 'unknown' || sRaw === '')
        {
            continue;
        }
        const v = toValue(String(sRaw));
        if (v === null)
        {
            continue;
        }

        let ts: Date | null = null;
        const tsRaw = item?.lu ?? item?.lc ?? item?.last_updated ?? item?.last_changed ?? null;
        if (typeof tsRaw === 'number')
        {
            ts = new Date(tsRaw > 1e12 ? tsRaw : tsRaw * 1000);
        }
        else if (typeof tsRaw === 'string')
        {
            const asNum = Number(tsRaw);
            ts = (Number.isFinite(asNum) && asNum > 1e9) ? new Date(asNum > 1e12 ? asNum : asNum * 1000) : new Date(tsRaw);
        }
        if ((!ts || isNaN(ts.getTime())) && lastTsMs !== null)
        {
            ts = new Date(lastTsMs);
        }
        if (!ts || isNaN(ts.getTime()))
        {
            continue;
        }

        lastTsMs = ts.getTime();
        times.push(ts);
        values.push(v);
    }
    return { times, values };
}


//Shared single-entity history fetch (irradiance + weather-override): clamp `end` to now, try
//`recorder/statistics_during_period` (`mean`, 5-min buckets), fall back to `history/history_during_period` when the
//stats array comes back empty (no LTS tracking), persist the result via saveDurableSeries, and on any throw warn
//once and restore the durable copy. `parseStats`/`parseRaw` do the caller's own value derivation and clamping.
export async function fetchStatsOrRawHistory(
    hass:       HassLike,
    entityId:   string,
    start:      Date,
    end:        Date,
    durableKey: string,
    opts: {
        parseStats:  (arr: any[]) => RawSeries;
        parseRaw:    (arr: any[]) => RawSeries;
        warnKey:     string;
        warnMessage: string;
    },
): Promise<RawSeries | null>
{
    if (!hass?.callWS)
    {
        return null;
    }
    try
    {
        const now = new Date();
        const fetchEnd = end > now ? now : end;
        if (start >= fetchEnd)
        {
            return { times: [], values: [] };
        }

        let series: RawSeries;
        const statsResult: any = await callWS<any>(hass, {
            type:          'recorder/statistics_during_period',
            start_time:    start.toISOString(),
            end_time:      fetchEnd.toISOString(),
            statistic_ids: [entityId],
            period:        '5minute',
            types:         ['mean'],
        });
        const statsArr: any[] = (statsResult && statsResult[entityId]) ?? [];
        if (statsArr.length > 0)
        {
            series = opts.parseStats(statsArr);
        }
        else
        {
            const rawResult: any = await callWS<any>(hass, {
                type:                     'history/history_during_period',
                start_time:               start.toISOString(),
                end_time:                 fetchEnd.toISOString(),
                entity_ids:               [entityId],
                minimal_response:         true,
                no_attributes:            true,
                significant_changes_only: true,
            });
            series = opts.parseRaw((rawResult && rawResult[entityId]) ?? []);
        }

        saveDurableSeries(durableKey, series);
        return series;
    }
    catch (_e)
    {
        warnOnce(opts.warnKey, opts.warnMessage);
        return loadDurableSeries(durableKey, DAY_MS);
    }
}
