import { describe, it, expect } from 'vitest';
import { alwaysDaylight, type HeliosConfig } from '../src/core/config/helios-config';

describe('always daylight', () =>
{
    it('is off unless it is asked for', () =>
    {
        expect(alwaysDaylight(undefined)).toBe(false);
        expect(alwaysDaylight({ 'always-daylight': 'yes' } as HeliosConfig)).toBe(false);
        expect(alwaysDaylight({ 'always-daylight': true } as HeliosConfig)).toBe(true);
    });
});
