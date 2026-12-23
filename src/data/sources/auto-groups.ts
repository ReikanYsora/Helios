//Groups that fill themselves (#321): the devices that used the most energy over the last day take the groups nobody
//assigned, one device per group, under its own name, icon and dashboard colour. The answer is written into the config
//the card works from, so the chips, the curves and the panels read an automatic group like any other; the user's own
//configuration is never touched.
//
//A ranking that follows the live draw would swap chips at every kettle. So devices are ranked on energy, and a device
//already shown keeps its group until a challenger uses clearly more.

import type { HeliosConfig } from '../../core/config/helios-config';
import { GROUP_COUNT, hiddenDevices, monitoringGroups } from '../../core/config/helios-config';
import { autoGroups } from '../../core/config/chip-options';
import { DAY_MS, HOUR_MS } from '../../core/config/constants';
import { deviceColorByIndex } from '../../core/format/format';
import type { HassLike } from '../../core/ha-types';
import type { KeyedFetch } from '../source-fetch';
import type { DeviceConsumption, EnergyDefaults } from './energy-prefs';
import { deviceName } from './device-consumption';
import { fetchChangeById } from './energy-stats';

//How much more a device must use to take the place of one on show.
const CHALLENGE = 1.2;
//The ranking moves once an hour at most: hourly statistics change no faster. Until there is one, whether the recorder is
//late or the devices have used nothing, it is asked for a little more often.
const RANK_EVERY_MS  = HOUR_MS;
const RETRY_EVERY_MS = HOUR_MS / 12;

export type AutoSlots = ReadonlyMap<number, string>;   //group -> statConsumption

//Which device takes which free group. `previous` is what is on show, kept unless beaten.
export function rankAutoGroups(
    config: HeliosConfig | undefined, devices: readonly DeviceConsumption[], kwhById: ReadonlyMap<string, number>, previous: AutoSlots,
): Map<number, string>
{
    const assigned = monitoringGroups(config);
    const hidden   = hiddenDevices(config);
    const taken    = new Set(assigned.values());
    const free     = Array.from({ length: GROUP_COUNT }, (_v, i) => i + 1).filter((g) => !taken.has(g));
    //A meter that others are counted in (a sub-panel) would show the same energy twice.
    const parents  = new Set(devices.map((d) => d.includedInStat).filter((id) => id !== ''));
    const onShow   = new Set(previous.values());
    const weight   = (id: string): number => (kwhById.get(id) ?? 0) * (onShow.has(id) ? CHALLENGE : 1);
    const winners  = devices
        .map((d) => d.statConsumption)
        .filter((id) => id !== '' && !assigned.has(id) && !hidden.has(id) && !parents.has(id) && (kwhById.get(id) ?? 0) > 0)
        .sort((a, b) => weight(b) - weight(a))
        .slice(0, free.length);

    const out = new Map<number, string>();
    for (const g of free)
    {
        const kept = previous.get(g);
        if (kept && winners.includes(kept))
        {
            out.set(g, kept);
        }
    }
    const placed  = new Set(out.values());
    const waiting = winners.filter((id) => !placed.has(id));
    for (const g of free)
    {
        const next = out.has(g) ? undefined : waiting.shift();
        if (next)
        {
            out.set(g, next);
        }
    }
    return out;
}

export interface AutoGroupsHost
{
    readonly hass: HassLike;
    readonly _energyDefaults: EnergyDefaults;
    _autoSlots: AutoSlots;
    _autoFetch: KeyedFetch;
}

//Refresh the ranking for the user's own config. `done` runs only when the groups changed.
export function refreshAutoGroups(host: AutoGroupsHost, config: HeliosConfig | undefined, done: () => void): void
{
    const devices = host._energyDefaults.devices;
    const ids = [...new Set(devices.map((d) => d.statConsumption).filter((id) => id !== ''))].sort();
    if (!autoGroups(config) || ids.length === 0)
    {
        if (host._autoSlots.size > 0)
        {
            host._autoSlots = new Map();
            done();
        }
        return;
    }
    const endMs = Math.floor(Date.now() / RANK_EVERY_MS) * RANK_EVERY_MS;
    const setup = JSON.stringify([[...monitoringGroups(config)], [...hiddenDevices(config)]]);
    const attempt = host._autoSlots.size === 0 ? Math.floor(Date.now() / RETRY_EVERY_MS) : 0;
    host._autoFetch.run(`${ids.join(',')}|${endMs}|${setup}|${attempt}`, async () =>
    {
        const byId = await fetchChangeById(host.hass, ids, endMs - DAY_MS, endMs, 'hour');
        if (!byId)
        {
            return;
        }
        const kwh  = new Map(ids.map((id) => [id, (byId[id] ?? []).reduce((sum, b) => sum + Math.max(0, b.kwh), 0)]));
        const next = rankAutoGroups(config, devices, kwh, host._autoSlots);
        if (JSON.stringify([...next].sort()) !== JSON.stringify([...host._autoSlots].sort()))
        {
            host._autoSlots = next;
            done();
        }
    });
}

function groupMap(config: HeliosConfig, key: string): Record<string, unknown>
{
    const raw = config[key];
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
}

//The config the card works from: the user's, with the automatic groups filled in. What the user set on a group (a name,
//an icon, a colour) still wins.
export function withAutoGroups(
    config: HeliosConfig, slots: AutoSlots, defaults: EnergyDefaults, hass: HassLike, el: Element | null,
): HeliosConfig
{
    if (slots.size === 0 || !autoGroups(config))
    {
        return config;
    }
    const groups = groupMap(config, 'monitoring-groups');
    const names  = groupMap(config, 'monitoring-group-names');
    const icons  = groupMap(config, 'monitoring-group-icons');
    const colors = groupMap(config, 'monitoring-group-colors');
    const named: Record<string, boolean> = {};
    for (const [g, id] of slots)
    {
        const dev = defaults.devices.find((d) => d.statConsumption === id);
        if (dev)
        {
            groups[id] = g;
            names[g]  ||= deviceName(hass, dev);
            //No generic glyph for a device without an icon of its own: four of the same tell nobody which is which. The
            //chip then says the name (monitoring-group-named).
            icons[g]  ||= String(hass?.states?.[id]?.attributes?.icon ?? '');
            named[g]    = true;
            colors[g] ||= deviceColorByIndex(el, dev.index);
        }
    }
    return {
        ...config,
        'monitoring-groups':       groups,
        'monitoring-group-names':  names,
        'monitoring-group-icons':  icons,
        'monitoring-group-colors': colors,
        'monitoring-group-named':  named,
    };
}
