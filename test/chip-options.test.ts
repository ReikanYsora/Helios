import { describe, expect, it } from 'vitest';
import { chipOffset, chipScale, customChips, MAX_CUSTOM_CHIPS } from '../src/core/config/chip-options';
import { arrangeChips } from '../src/hud/chip-layout';

const LAYOUT = {
    home:         { x: 200, y: 150 },
    pvLabel:      { x: 200, y: 90 },
    gridLabel:    { x: 116, y: 120 },
    batteryLabel: { x: 284, y: 120 },
    groupLabels:  [{ x: 116, y: 180 }, { x: 116, y: 210 }, { x: 284, y: 180 }, { x: 284, y: 210 }],
};

describe('chip layout', () =>
{
    it('leaves a card without the options exactly where it was', () =>
    {
        const { scale, leftX, rightX, ...rest } = arrangeChips(LAYOUT, {});
        expect(rest).toEqual(LAYOUT);
        expect([scale, leftX, rightX]).toEqual([1, 116, 284]);
    });

    it('spreads the cluster with the chips, about the home', () =>
    {
        const a = arrangeChips(LAYOUT, { 'chip-size': 150 });
        expect(a.pvLabel).toEqual({ x: 200, y: 60 });
        expect(a.gridLabel).toEqual({ x: 74, y: 105 });
        expect(a.home).toEqual(LAYOUT.home);
    });

    it('mirrors one axis or both', () =>
    {
        expect(arrangeChips(LAYOUT, { 'chip-layout': 'mirror-vertical' }).pvLabel).toEqual({ x: 200, y: 210 });
        expect(arrangeChips(LAYOUT, { 'chip-layout': 'mirror-horizontal' }).gridLabel).toEqual({ x: 284, y: 120 });
        expect(arrangeChips(LAYOUT, { 'chip-layout': 'mirror-both' }).groupLabels[0]).toEqual({ x: 284, y: 120 });
    });

    it('moves one chip and none of the groups lined up with it', () =>
    {
        const a = arrangeChips(LAYOUT, { 'chip-offsets': { grid: [-20, 5] } });
        expect(a.gridLabel).toEqual({ x: 96, y: 125 });
        expect(a.leftX).toBe(116);
        expect(a.groupLabels[0]).toEqual(LAYOUT.groupLabels[0]);
    });
});

describe('chip options', () =>
{
    it('takes a size in percent, within reason', () =>
    {
        expect([{}, { 'chip-size': 120 }, { 'chip-size': '80' }, { 'chip-size': 5 }, { 'chip-size': 'big' }].map(chipScale))
            .toEqual([1, 1.2, 0.8, 0.7, 1]);
    });

    it('reads an offset as a list or as text, and nothing as nothing', () =>
    {
        expect(chipOffset({ 'chip-offsets': { grid: '10, -4' } }, 'grid')).toEqual({ x: 10, y: -4 });
        expect(chipOffset({ 'chip-offsets': { grid: [10] } }, 'grid')).toEqual({ x: 10, y: 0 });
        expect(chipOffset({ 'chip-offsets': 'nonsense' }, 'grid')).toEqual({ x: 0, y: 0 });
    });

    it('keeps the chips that name an entity, and not more than the row can carry', () =>
    {
        expect(customChips({ 'custom-chips': ['sensor.tank', { entity: '' }, null, { entity: ' sensor.car ', name: 'Car' }] })).toEqual([
            { entity: 'sensor.tank', name: '', icon: '', color: '' },
            { entity: 'sensor.car', name: 'Car', icon: '', color: '' },
        ]);
        expect(customChips({ 'custom-chips': Array.from({ length: 20 }, (_v, i) => `sensor.s${i}`) })).toHaveLength(MAX_CUSTOM_CHIPS);
        expect(customChips({ 'custom-chips': 'sensor.tank' })).toEqual([]);
    });
});
