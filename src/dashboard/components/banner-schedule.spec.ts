import { describe, expect, it } from 'vitest';
import { formatRelative, nextChange, resolveLive, splitItems, type ScheduleItem } from './banner-schedule';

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
});
