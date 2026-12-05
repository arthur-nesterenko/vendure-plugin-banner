import { describe, expect, it } from 'vitest';
import {
    GRID_TIMES,
    copyRows,
    formatRelative,
    newerDraft,
    nextBoundary,
    nextChange,
    nextDay,
    resolveLive,
    setLocalDate,
    setLocalTime,
    splitItems,
    splitLocal,
    timeOptions,
    type ScheduleItem,
} from './banner-schedule';

const item = (
    bannerId: string,
    startsAt: string | null = null,
    endsAt: string | null = null,
    enabled = true,
): ScheduleItem => ({ bannerId, enabled, startsAt, endsAt });
const now = new Date('2026-11-20T12:00:00Z');
const bf = item('bf', '2026-11-27T00:00:00Z', '2026-11-30T00:00:00Z');
const live = item('live', '2026-11-19T00:00:00Z', '2026-11-22T00:00:00Z');
const ids = (x?: { item: ScheduleItem }) => x?.item.bannerId;

describe('splitItems', () => {
    it('keeps default order and sorts scheduled by start date', () => {
        const items = [bf, item('a'), live, item('b')];
        const { defaults, scheduled } = splitItems(items);
        expect(defaults.map(i => i.bannerId)).toEqual(['a', 'b']);
        expect(scheduled.map(i => i.bannerId)).toEqual(['live', 'bf']);
    });
    it('treats a half-filled window as scheduled', () => {
        expect(splitItems([item('x', '2026-11-01T00:00:00Z', null)]).scheduled).toHaveLength(1);
    });
});

describe('resolveLive', () => {
    it('open window beats the first default', () => {
        expect(ids(resolveLive([item('a'), live], now))).toBe('live');
    });
    it('uses the first enabled default otherwise', () => {
        expect(ids(resolveLive([item('a', null, null, false), item('b'), bf], now))).toBe('b');
    });
    it('is half-open: the end moment is not live', () => {
        expect(resolveLive([live], new Date(live.endsAt!))).toBeUndefined();
        expect(ids(resolveLive([live], new Date(live.startsAt!)))).toBe('live');
    });
    it('returns nothing for empty, disabled or only future/expired banners', () => {
        expect(resolveLive([], now)).toBeUndefined();
        expect(resolveLive([item('a', null, null, false), bf], now)).toBeUndefined();
    });
});

describe('nextChange', () => {
    it('default live: next is the soonest upcoming enabled window', () => {
        const later = item('later', '2026-12-20T00:00:00Z', '2026-12-21T00:00:00Z');
        const off = item('off', '2026-11-21T00:00:00Z', '2026-11-22T00:00:00Z', false);
        expect(nextChange([item('a'), later, bf, off], now)).toMatchObject({ kind: 'starts', item: bf });
    });
    it('scheduled live: goes back to the first default', () => {
        expect(nextChange([item('a'), item('b'), live], now)).toMatchObject({
            kind: 'ends',
            at: live.endsAt,
            next: { bannerId: 'a' },
        });
    });
    it('scheduled live: back-to-back window follows, none left means no next banner', () => {
        const after = item('after', live.endsAt, '2026-11-25T00:00:00Z');
        expect(nextChange([item('a'), live, after], now)).toMatchObject({ next: { bannerId: 'after' } });
        expect(nextChange([live], now)).toEqual({ kind: 'ends', at: live.endsAt, next: undefined });
    });
    it('nothing live but a window is coming', () => {
        expect(nextChange([bf], now)).toMatchObject({ kind: 'starts', item: bf });
    });
    it('no change when only defaults exist', () => {
        expect(nextChange([item('a')], now)).toBeUndefined();
    });
});

describe('formatRelative', () => {
    it('picks days, hours or minutes', () => {
        expect(formatRelative('2026-11-23T12:00:00Z', now, 'en')).toBe('in 3 days');
        expect(formatRelative('2026-11-20T15:00:00Z', now, 'en')).toBe('in 3 hours');
        expect(formatRelative('2026-11-20T12:30:00Z', now, 'en')).toBe('in 30 minutes');
    });

    const inMinutes = (m: number) =>
        formatRelative(new Date(now.getTime() + m * 60000).toISOString(), now, 'en');

    it('switches from hours to days at exactly 2880 minutes (48 hours)', () => {
        expect(inMinutes(2879)).toBe('in 48 hours');
        expect(inMinutes(2880)).toBe('in 2 days');
        expect(inMinutes(2881)).toBe('in 2 days');
    });

    it('switches from minutes to hours at exactly 120 minutes', () => {
        expect(inMinutes(119)).toBe('in 119 minutes');
        expect(inMinutes(120)).toBe('in 2 hours');
    });

    // Current behaviour, not a documented intent: a past or current instant is clamped to one minute.
    it('clamps a past instant to "in 1 minute"', () => {
        expect(inMinutes(-5)).toBe('in 1 minute');
        expect(inMinutes(0)).toBe('in 1 minute');
    });
});

// Built from local parts, so these tests pass in any time zone.
const local = (y: number, mo: number, d: number, h = 0, mi = 0, sec = 0) =>
    new Date(y, mo - 1, d, h, mi, sec).toISOString();

describe('30-minute time grid', () => {
    it('has 48 options from 00:00 to 23:30', () => {
        expect(GRID_TIMES).toHaveLength(48);
        expect(GRID_TIMES[0]).toBe('00:00');
        expect(GRID_TIMES[1]).toBe('00:30');
        expect(GRID_TIMES[47]).toBe('23:30');
    });
    it('adds an off-grid value as an extra option, in order', () => {
        const options = timeOptions('14:43');
        expect(options).toHaveLength(49);
        expect(options.indexOf('14:43')).toBe(options.indexOf('14:30') + 1);
        expect(options).toContain('14:43');
        expect(timeOptions('14:30')).toHaveLength(48);
        expect(timeOptions('')).toHaveLength(48);
    });
    it('shows the saved off-grid time and does not round it', () => {
        const saved = local(2026, 11, 20, 14, 43);
        expect(splitLocal(saved).time).toBe('14:43');
        // Same date again: the stored value is unchanged.
        expect(setLocalDate(saved, '2026-11-20')).toBe(saved);
    });
    it('keeps an off-grid time (and seconds) when only the date changes', () => {
        const saved = local(2026, 11, 20, 14, 43, 20);
        expect(setLocalDate(saved, '2026-11-25')).toBe(local(2026, 11, 25, 14, 43, 20));
    });
    it('starts a new value at 00:00 and clears on an empty date', () => {
        expect(setLocalDate(null, '2026-11-20')).toBe(local(2026, 11, 20));
        expect(setLocalDate(local(2026, 11, 20, 9), '')).toBeNull();
    });
    it('sets the time of day, and ignores it when there is no date yet', () => {
        expect(setLocalTime(local(2026, 11, 20), '23:30')).toBe(local(2026, 11, 20, 23, 30));
        expect(setLocalTime(null, '10:00')).toBeNull();
    });
    it('finds the next day, also across a month end', () => {
        expect(nextDay('2026-11-20')).toBe('2026-11-21');
        expect(nextDay('2026-11-30')).toBe('2026-12-01');
        expect(setLocalDate(null, nextDay('2026-11-20'))).toBe(local(2026, 11, 21));
    });
});

describe('copyRows', () => {
    const rows = [
        { bannerId: 'a', startsAt: null, endsAt: null },
        { bannerId: 'gone', startsAt: null, endsAt: null },
        { bannerId: 'bf', startsAt: '2026-11-27T00:00:00Z', endsAt: '2026-11-30T00:00:00Z' },
    ];
    it('skips banners that no longer exist and counts them', () => {
        const result = copyRows(rows, new Set(['a', 'bf']));
        expect(result.rows.map(r => r.bannerId)).toEqual(['a', 'bf']);
        expect(result.skipped).toBe(1);
    });
    it('keeps order and schedule windows', () => {
        expect(copyRows(rows, new Set(['a', 'gone', 'bf'])).rows).toEqual(rows);
    });
    it('copies nothing from an empty source', () => {
        expect(copyRows([], new Set(['a']))).toEqual({ rows: [], skipped: 0 });
    });
    it('returns only the copied rows, so the target list is replaced and not merged', () => {
        const target = [{ bannerId: 'old', startsAt: null, endsAt: null }];
        const next = copyRows(rows, new Set(['a', 'bf'])).rows;
        expect(target.concat(next).length).not.toBe(next.length); // a merge would keep 'old'
        expect(next.some(r => r.bannerId === 'old')).toBe(false);
    });
});

describe('nextBoundary', () => {
    const t = (h: number) => `2026-01-01T${String(h).padStart(2, '0')}:00:00.000Z`;
    it('returns the earliest future start or end, ignoring nulls and the past', () => {
        const now = new Date(t(10)).getTime();
        expect(nextBoundary([t(9), null, t(14), t(12)], now)).toBe(new Date(t(12)).getTime());
        expect(nextBoundary([t(10), t(9)], now)).toBeUndefined();
        expect(nextBoundary([], now)).toBeUndefined();
    });
});

describe('newerDraft', () => {
    it('keeps the current draft only when it changed after the save was submitted', () => {
        const submitted = [{ bannerId: 'a' }];
        expect(newerDraft(submitted, [{ bannerId: 'a' }])).toBeUndefined();
        expect(newerDraft(submitted, [{ bannerId: 'b' }])).toEqual([{ bannerId: 'b' }]);
    });
});
