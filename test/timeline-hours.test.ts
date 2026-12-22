import { describe, it, expect } from 'vitest';
import { formatTimelineLabel } from '../src/timeline/timeline-model';

describe('the hours under the timeline', () =>
{
    it('follow the 12 or 24 hour choice of the profile, whatever the language', () =>
    {
        const four = new Date(2026, 5, 20, 16, 0);
        expect(formatTimelineLabel('intraday', four, { language: 'en', locale: { language: 'en', time_format: '24' } })).toBe('16:00');
        expect(formatTimelineLabel('intraday', four, { language: 'en', locale: { language: 'en', time_format: '12' } })).toContain('04:00');
        expect(formatTimelineLabel('intraday', new Date(2026, 5, 20, 0, 0), { language: 'en', locale: { language: 'en', time_format: '24' } })).toBe('00:00');
    });
});
