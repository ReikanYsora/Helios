import { describe, expect, it } from 'vitest';
import { customChipText, parseCustomRows } from '../src/data/sources/custom-chips';
import type { HassLike } from '../src/core/ha-types';

const hass = (state: string, unit?: string, more: object = {}) =>
    ({ states: { 'sensor.x': { state, attributes: { unit_of_measurement: unit } } }, language: 'en', locale: { language: 'en' }, ...more }) as unknown as HassLike;
const text = (h: HassLike, atMs: number | null = null, series = new Map()) =>
    customChipText({ hass: h, _customSeries: series }, 'sensor.x', atMs, 1, 'kW');

describe('a chip of the user\'s own', () =>
{
    it('says what Home Assistant says', () =>
    {
        expect(text(hass('on', undefined, { formatEntityState: () => 'Open' }))).toBe('Open');
        expect(text(hass('63', '%'))).toBe('63.0 %');
        expect(text(hass('1500', 'W'))).toBe('1.5 kW');
        expect(text(hass('charging'))).toBe('charging');
    });

    it('says when there is nothing to say', () =>
    {
        expect(text(hass('unavailable', '%'))).toBe('–');
        expect(customChipText({ hass: hass('1'), _customSeries: new Map() }, 'sensor.gone', null, 1, 'kW')).toBe('–');
    });

    it('reads the past from the statistics, never today\'s value', () =>
    {
        const series = parseCustomRows({ 'sensor.x': [{ start: 1_000_000_000_000, end: 1_000_000_300_000, mean: 41 }, { start: 1_000_000_300_000, end: 1_000_000_600_000, state: 42 }] }, ['sensor.x', 'sensor.y']);
        expect(series.has('sensor.y')).toBe(false);
        expect(text(hass('63', '%'), 1_000_000_100_000, series)).toBe('41.0 %');
        expect(text(hass('63', '%'), 1_000_000_400_000, series)).toBe('42.0 %');
        expect(text(hass('63', '%'), 1_000_000_900_000, series)).toBe('–');
    });
});
