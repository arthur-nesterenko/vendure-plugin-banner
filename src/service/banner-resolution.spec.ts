import { describe, expect, it } from 'vitest';
import { ResolvableItem, resolveItems, validateBannerItems } from './banner-resolution';

const d = (s: string) => new Date(s);
const BF_START = d('2026-11-27T00:00:00Z');
const BF_END = d('2026-11-30T00:00:00Z');

let seq = 0;
/** position is the array order, like the saved configuration */
const list = (
    ...defs: Array<{ id: string; enabled?: boolean; startsAt?: Date; endsAt?: Date }>
): ResolvableItem[] =>
    defs.map((x, position) => ({
        id: ++seq,
        position,
        startsAt: x.startsAt,
        endsAt: x.endsAt,
        banner: { id: x.id, enabled: x.enabled ?? true },
    }));
const live = (items: ResolvableItem[], at: string) => resolveItems(items, d(at)).active?.banner.id;
const status = (items: ResolvableItem[], at: string, bannerId: string) => {
    const r = resolveItems(items, d(at));
    return r.statuses.get(items.find(i => i.banner.id === bannerId)!.id);
};

describe('resolveItems: Black Friday scenario (general first, BF second with dates)', () => {
    const items = list({ id: 'general' }, { id: 'black-friday', startsAt: BF_START, endsAt: BF_END });

    it('shows the general banner before, the BF banner during, and general again after', () => {
        expect(live(items, '2026-11-26T23:59:59Z')).toBe('general');
        expect(live(items, '2026-11-27T00:00:00Z')).toBe('black-friday'); // startsAt inclusive
        expect(live(items, '2026-11-29T23:59:59Z')).toBe('black-friday');
        expect(live(items, '2026-11-30T00:00:00Z')).toBe('general'); // endsAt exclusive
    });

    it('reports a status per phase, from the same function the storefront uses', () => {
        expect(status(items, '2026-11-01T00:00:00Z', 'general')).toBe('ACTIVE');
        expect(status(items, '2026-11-01T00:00:00Z', 'black-friday')).toBe('UPCOMING');
        expect(status(items, '2026-11-28T00:00:00Z', 'black-friday')).toBe('SCHEDULED_OVERRIDE_ACTIVE');
        expect(status(items, '2026-11-28T00:00:00Z', 'general')).toBe('QUEUED_FALLBACK');
        expect(status(items, '2026-12-05T00:00:00Z', 'black-friday')).toBe('EXPIRED');
        expect(status(items, '2026-12-05T00:00:00Z', 'general')).toBe('ACTIVE');
    });
});

describe('resolveItems: order, disabled banners, permanence', () => {
    it('skips a disabled banner, even the first one, and marks it', () => {
        const items = list({ id: 'a', enabled: false }, { id: 'b' });
        expect(live(items, '2026-01-01T00:00:00Z')).toBe('b');
        expect(status(items, '2026-01-01T00:00:00Z', 'a')).toBe('BANNER_DISABLED');
    });

    it('a scheduled banner at the top never wins outside its window (no accidental permanence)', () => {
        const items = list({ id: 'promo', startsAt: BF_START, endsAt: BF_END }, { id: 'general' });
        expect(live(items, '2026-12-05T00:00:00Z')).toBe('general');
    });

    it('promotes a banner permanently by dragging it to the first place', () => {
        const before = list({ id: 'general' }, { id: 'new-collection' });
        expect(live(before, '2026-01-01T00:00:00Z')).toBe('general');
        const after = list({ id: 'new-collection' }, { id: 'general' });
        expect(live(after, '2026-01-01T00:00:00Z')).toBe('new-collection');
    });

    it('returns nothing when only scheduled or disabled banners remain', () => {
        const items = list(
            { id: 'promo', startsAt: BF_START, endsAt: BF_END },
            { id: 'off', enabled: false },
        );
        expect(live(items, '2026-01-01T00:00:00Z')).toBeUndefined();
        expect(live([], '2026-01-01T00:00:00Z')).toBeUndefined();
    });

    it('a disabled scheduled banner does not override', () => {
        const items = list(
            { id: 'general' },
            { id: 'promo', enabled: false, startsAt: BF_START, endsAt: BF_END },
        );
        expect(live(items, '2026-11-28T00:00:00Z')).toBe('general');
    });

    it('takes the lowest position if bad data has two open windows', () => {
        const items = list(
            { id: 'general' },
            { id: 'x', startsAt: BF_START, endsAt: BF_END },
            { id: 'y', startsAt: BF_START, endsAt: BF_END },
        );
        expect(live(items, '2026-11-28T00:00:00Z')).toBe('x');
    });
});

describe('validateBannerItems', () => {
    const w = (a: string, b: string) => ({ startsAt: d(a), endsAt: d(b) });

    it('accepts unscheduled banners and non-overlapping windows, including back-to-back', () => {
        expect(() =>
            validateBannerItems([
                { bannerId: 1 },
                { bannerId: 2, ...w('2026-11-27T00:00:00Z', '2026-11-30T00:00:00Z') },
                { bannerId: 3, ...w('2026-11-30T00:00:00Z', '2026-12-02T00:00:00Z') },
            ]),
        ).not.toThrow();
    });

    it('accepts back-to-back windows whichever one is listed first', () => {
        const earlier = { bannerId: 1, ...w('2026-11-27T00:00:00Z', '2026-11-30T00:00:00Z') };
        const later = { bannerId: 2, ...w('2026-11-30T00:00:00Z', '2026-12-02T00:00:00Z') };
        expect(() => validateBannerItems([earlier, later])).not.toThrow();
        expect(() => validateBannerItems([later, earlier])).not.toThrow();
    });

    it('rejects overlapping windows in either order, naming both banners', () => {
        const first = { bannerId: 1, ...w('2026-11-27T00:00:00Z', '2026-11-30T00:00:00Z') };
        const second = { bannerId: 2, ...w('2026-11-29T00:00:00Z', '2026-12-02T00:00:00Z') };
        expect(() => validateBannerItems([first, second])).toThrow(
            /Banner 1 and banner 2 have overlapping schedules/,
        );
        expect(() => validateBannerItems([second, first])).toThrow(
            /Banner 1 and banner 2 have overlapping schedules/,
        );
    });

    it('rejects a window that contains another one', () => {
        const outer = { bannerId: 1, ...w('2026-11-01T00:00:00Z', '2026-12-31T00:00:00Z') };
        const inner = { bannerId: 2, ...w('2026-11-27T00:00:00Z', '2026-11-30T00:00:00Z') };
        expect(() => validateBannerItems([outer, inner])).toThrow(/overlapping/);
        expect(() => validateBannerItems([inner, outer])).toThrow(/overlapping/);
    });

    it('rejects a window with only one date, or start >= end', () => {
        expect(() => validateBannerItems([{ bannerId: 1, startsAt: d('2026-11-27T00:00:00Z') }])).toThrow(
            /both/,
        );
        expect(() =>
            validateBannerItems([{ bannerId: 1, ...w('2026-11-30T00:00:00Z', '2026-11-27T00:00:00Z') }]),
        ).toThrow(/before/);
        expect(() =>
            validateBannerItems([{ bannerId: 1, ...w('2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z') }]),
        ).toThrow(/before/);
    });

    it('rejects the same banner twice', () => {
        expect(() => validateBannerItems([{ bannerId: 1 }, { bannerId: '1' }])).toThrow(/twice/);
    });
});
