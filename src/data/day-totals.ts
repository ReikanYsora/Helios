//What a day adds up to, from its midnight to a given instant: the money it cost, and how much of the home it fed by
//itself. Read from the same recorder series the curves draw, so the chips and the Energy dashboard agree.

import type { ChangeBucket } from './sources/energy-stats';
import { startOfDay } from '../core/time/timezone';

export interface DayTotalsHost
{
    readonly _costImportSeries: ChangeBucket[] | null;
    readonly _costExportSeries: ChangeBucket[] | null;
    readonly _pvChangeSeries: ChangeBucket[] | null;
    readonly _gridImportChangeSeries: ChangeBucket[] | null;
    readonly _generatorChangeSeries: ChangeBucket[] | null;
    readonly _gridExportChangeSeries: ChangeBucket[] | null;
    readonly _batteryChargeChangeSeries: ChangeBucket[] | null;
    readonly _batteryDischargeChangeSeries: ChangeBucket[] | null;
}

//Sum of the buckets that start in the day, up to the instant. Null when the series holds nothing for that day: a day
//without a reading is not a day at zero.
function daySum(series: ChangeBucket[] | null, atMs: number): number | null
{
    const fromMs = startOfDay(new Date(atMs)).getTime();
    let sum: number | null = null;
    for (const b of series ?? [])
    {
        if (b.startMs >= fromMs && b.startMs < atMs && Number.isFinite(b.kwh))
        {
            sum = (sum ?? 0) + b.kwh;
        }
    }
    return sum;
}

//Net money of the day so far: what was bought minus what was sold. Null without a cost statistic for that day.
export function dayCost(host: DayTotalsHost, atMs: number): number | null
{
    const spent  = daySum(host._costImportSeries, atMs);
    const earned = daySum(host._costExportSeries, atMs);
    return spent === null && earned === null ? null : (spent ?? 0) - (earned ?? 0);
}

//Under this the ratio is noise: the first minutes after midnight.
const MIN_HOME_KWH = 0.01;

//Share (0..1) of the home's use that did not come from the grid, over the day so far, the way the Energy dashboard's own
//gauge counts it. A generator counts as bought, as it does there. Energy bought to fill a battery counts against the day, as it does there.
export function daySelfSufficiency(host: DayTotalsHost, atMs: number): number | null
{
    const import_ = daySum(host._gridImportChangeSeries, atMs);
    const fuel    = daySum(host._generatorChangeSeries, atMs);
    const bought  = import_ === null && fuel === null ? null : (import_ ?? 0) + (fuel ?? 0);
    const solar  = daySum(host._pvChangeSeries, atMs);
    if (bought === null)
    {
        return null;
    }
    const home = (solar ?? 0) + bought - (daySum(host._gridExportChangeSeries, atMs) ?? 0)
        + (daySum(host._batteryDischargeChangeSeries, atMs) ?? 0) - (daySum(host._batteryChargeChangeSeries, atMs) ?? 0);
    return home < MIN_HOME_KWH ? null : 1 - Math.min(1, Math.max(0, bought) / home);
}
