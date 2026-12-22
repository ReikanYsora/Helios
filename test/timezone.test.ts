import { describe, it, expect, afterEach } from 'vitest';
import { setServerTimeZone, setShowServerTime, startOfDay, addDays, addMonths, isoWeekday, dayOfMonth, displayTimeZone } from '../src/core/time/timezone';
import { buildTimelineModel, formatTimelineLabel } from '../src/timeline/timeline-model';
import { formatHaTime } from '../src/core/format/format';
import { HOUR_MS } from '../src/core/config/constants';

//Issue #447: a home in Vietnam read from Canada, its owner having asked Home Assistant for the server's time.
const use = (tz: string, server: boolean): void => { setServerTimeZone(tz); setShowServerTime(server); };
afterEach(() => use('', false));

describe('days on the clock the user chose', () =>
{
    it('are cut at the home\'s midnight, wherever the screen is', () =>
    {
        use('Asia/Ho_Chi_Minh', true);
        const noonInHanoi = new Date('2026-09-15T05:00:00Z');
        expect(startOfDay(noonInHanoi).toISOString()).toBe('2026-09-14T17:00:00.000Z');
        expect(addDays(startOfDay(noonInHanoi), 1).toISOString()).toBe('2026-09-15T17:00:00.000Z');
        expect(isoWeekday(noonInHanoi)).toBe(1);   //a Tuesday there
        expect(dayOfMonth(new Date('2026-09-15T18:00:00Z'))).toBe(16);
        expect(formatHaTime({ locale: { language: 'en', time_format: '24' } } as any, noonInHanoi)).toBe('12:00');
        const model = buildTimelineModel({}, startOfDay(noonInHanoi), addDays(startOfDay(noonInHanoi), 1), 8);
        expect(model.labels.map((l) => formatTimelineLabel(model.kind, l.date, { language: 'en-GB' }))).toEqual(
            ['03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00']);
    });

    it('keep their real length when the clocks change', () =>
    {
        use('Europe/Paris', true);
        const len = (iso: string): number =>
        {
            const d = startOfDay(new Date(iso));
            return (addDays(d, 1).getTime() - d.getTime()) / HOUR_MS;
        };
        expect([len('2026-03-29T12:00:00Z'), len('2026-10-24T12:00:00Z'), len('2026-10-25T12:00:00Z')]).toEqual([23, 24, 25]);
        expect(addMonths(startOfDay(new Date('2026-03-01T12:00:00Z')), 1).toISOString()).toBe('2026-03-31T22:00:00.000Z');
    });

    it('stay the browser\'s when that is what the user asked for', () =>
    {
        use('Asia/Ho_Chi_Minh', false);
        const d = new Date('2026-09-15T05:00:00Z');
        const browser = new Date(d);
        browser.setHours(0, 0, 0, 0);
        expect(displayTimeZone()).toBeUndefined();
        expect(startOfDay(d).getTime()).toBe(browser.getTime());
    });
});
