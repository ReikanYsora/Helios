import { describe, it, expect } from 'vitest';
import { sunChipMode, type HeliosConfig } from '../src/core/config/helios-config';

describe('what the sun chip reads out', () =>
{
    it('falls back to irradiance on anything unknown', () =>
    {
        expect(sunChipMode({ 'sun-chip-mode': 'forecast' } as HeliosConfig)).toBe('forecast');
        expect(sunChipMode({ 'sun-chip-mode': 'position' } as HeliosConfig)).toBe('position');
        expect(sunChipMode({ 'sun-chip-mode': 'nope' } as HeliosConfig)).toBe('irradiance');
        expect(sunChipMode(undefined)).toBe('irradiance');
    });
});
