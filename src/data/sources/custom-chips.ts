//Readings for the chips the user adds: any entity. Live, the chip says what Home Assistant says; at a past instant it
//reads the recorder's statistics, over the same window as everything else on the timeline. An entity that keeps no
//statistics has no past to show, and the chip says so rather than repeating today's value.

import type { HassLike, HassEntity } from '../../core/ha-types';
import type { HeliosConfig } from '../../core/config/helios-config';
import { customChips } from '../../core/config/chip-options';
import { formatEntityValue } from '../../core/format/format';
import type { PowerUnit } from '../../core/format/format';
import { localMidnightMinusDays } from '../../core/time/timezone';
import { callWS } from '../ha-gateway';
import type { KeyedFetch } from '../source-fetch';
import { changeRefreshAnchorMs, parseStatBoundary, type StatPeriod } from './energy-stats';

export interface ValueBucket { startMs: number; endMs: number; value: number }

export interface CustomChipsHost
{
    readonly hass: HassLike;
    readonly config: HeliosConfig | undefined;
    readonly _periodPastDays: number;
    readonly _storeFetchPeriod: StatPeriod;
    _customSeries: Map<string, ValueBucket[]>;
    _customFetch: KeyedFetch;
    requestUpdate(): void;
}

const NO_READING = '–';

function numeric(so: HassEntity | undefined): number
{
    return so && so.state.trim() !== '' ? Number(so.state) : NaN;
}

//The chip's text at an instant; `atMs` null = live.
export function customChipText(
    host: Pick<CustomChipsHost, 'hass' | '_customSeries'>, entity: string, atMs: number | null, decimals: number, powerU: PowerUnit,
): string
{
    const so = host.hass?.states?.[entity];
    const unit = String(so?.attributes?.unit_of_measurement ?? '').trim();
    if (atMs !== null)
    {
        const hit = host._customSeries.get(entity)?.find((b) => atMs >= b.startMs && atMs < b.endMs);
        return hit ? formatEntityValue(host.hass, hit.value, unit, decimals, powerU) : NO_READING;
    }
    if (!so || so.state === 'unavailable' || so.state === 'unknown')
    {
        return NO_READING;
    }
    //Home Assistant's own wording: the entity's precision, its unit, a translated state.
    return host.hass.formatEntityState?.(so)
        ?? (Number.isFinite(numeric(so)) ? formatEntityValue(host.hass, numeric(so), unit, decimals, powerU) : so.state);
}

export function parseCustomRows(
    res: Record<string, { start?: unknown; end?: unknown; mean?: number | null; state?: number | null }[]>, ids: string[],
): Map<string, ValueBucket[]>
{
    const out = new Map<string, ValueBucket[]>();
    for (const id of ids)
    {
        const buckets: ValueBucket[] = [];
        for (const row of res[id] ?? [])
        {
            const start = parseStatBoundary(row.start);
            const end   = parseStatBoundary(row.end);
            //A measurement has a mean, a counter only its state.
            const value = row.mean ?? row.state;
            if (start !== null && end !== null && typeof value === 'number' && Number.isFinite(value))
            {
                buckets.push({ startMs: start, endMs: end, value });
            }
        }
        if (buckets.length > 0)
        {
            out.set(id, buckets);
        }
    }
    return out;
}

export function refreshCustomChips(host: CustomChipsHost): void
{
    const ids = [...new Set(customChips(host.config).map((c) => c.entity))].sort();
    if (ids.length === 0 || !host.hass?.callWS)
    {
        return;
    }
    const startMs = localMidnightMinusDays(host._periodPastDays);
    const endMs   = changeRefreshAnchorMs();
    const period  = host._storeFetchPeriod;
    host._customFetch.run(`${period}|${ids.join(',')}|${startMs}|${endMs}`, async () =>
    {
        const res = await callWS<Record<string, { start?: unknown; end?: unknown; mean?: number | null; state?: number | null }[]>>(host.hass, {
            type:          'recorder/statistics_during_period',
            start_time:    new Date(startMs).toISOString(),
            end_time:      new Date(endMs).toISOString(),
            statistic_ids: ids,
            period,
            types:         ['mean', 'state'],
        }).catch(() => null);
        if (res)
        {
            host._customSeries = parseCustomRows(res, ids);
            host.requestUpdate();
        }
    });
}
