import { describe, expect, it } from 'vitest';
import { rankAutoGroups, withAutoGroups } from '../src/data/sources/auto-groups';
import type { DeviceConsumption, EnergyDefaults } from '../src/data/sources/energy-prefs';

const dev = (id: string, index: number, includedInStat = ''): DeviceConsumption =>
    ({ statConsumption: id, statRate: '', name: id.toUpperCase(), includedInStat, index });
const DEVICES = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => dev(id, i));
const KWH = new Map([['a', 1], ['b', 6], ['c', 5], ['d', 4], ['e', 3], ['f', 0]]);
const rank = (config: object, kwh = KWH, previous = new Map<number, string>(), devices = DEVICES) =>
    Object.fromEntries(rankAutoGroups(config, devices, kwh, previous));

describe('groups that fill themselves', () =>
{
    it('take the hungriest devices, hungriest first', () =>
    {
        expect(rank({})).toEqual({ 1: 'b', 2: 'c', 3: 'd', 4: 'e' });
    });

    it('leave alone the groups and the devices the user settled', () =>
    {
        expect(rank({ 'monitoring-groups': { a: 2 }, 'hidden-devices': ['b'] })).toEqual({ 1: 'c', 3: 'd', 4: 'e' });
    });

    it('keep a device in its group until another uses clearly more', () =>
    {
        const shown = new Map([[1, 'e'], [2, 'd'], [3, 'c'], [4, 'b']]);
        expect(rank({}, new Map([...KWH, ['a', 3.3]]), shown)).toEqual({ 1: 'e', 2: 'd', 3: 'c', 4: 'b' });
        expect(rank({}, new Map([...KWH, ['a', 9]]), shown)).toEqual({ 1: 'a', 2: 'd', 3: 'c', 4: 'b' });
    });

    it('do not count a sub-panel and what hangs on it twice', () =>
    {
        const devices = [dev('panel', 0), dev('oven', 1, 'panel'), dev('fridge', 2)];
        expect(rank({}, new Map([['panel', 9], ['oven', 5], ['fridge', 1]]), new Map(), devices)).toEqual({ 1: 'oven', 2: 'fridge' });
    });

    it('fill the card\'s working copy, and what the user named wins', () =>
    {
        const user = { 'auto-groups': true, 'monitoring-group-names': { 1: 'Mine' } };
        const out  = withAutoGroups(user, new Map([[1, 'b'], [2, 'c']]), { devices: DEVICES } as unknown as EnergyDefaults, { states: {} } as never, null);
        expect(out['monitoring-groups']).toEqual({ b: 1, c: 2 });
        expect(out['monitoring-group-names']).toEqual({ 1: 'Mine', 2: 'C' });
        expect(out['monitoring-group-icons']).toEqual({ 1: '', 2: '' });
        expect(out['monitoring-group-named']).toEqual({ 1: true, 2: true });
        expect(user).toEqual({ 'auto-groups': true, 'monitoring-group-names': { 1: 'Mine' } });
        expect(withAutoGroups({}, new Map([[1, 'b']]), { devices: DEVICES } as unknown as EnergyDefaults, { states: {} } as never, null)).toEqual({});
    });
});
