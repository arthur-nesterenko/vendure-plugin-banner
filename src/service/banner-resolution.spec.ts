import { describe, expect, it } from 'vitest';
import {
    ResolvableConfiguration,
    ResolvableItem,
    resolveActiveItem,
    validateBannerConfiguration,
} from './banner-resolution';

const NOW = new Date('2026-06-15T12:00:00Z');
const d = (s: string) => new Date(s);

let seq = 0;
const item = (bannerId: number, o: Partial<ResolvableItem> = {}): ResolvableItem => ({
    id: ++seq,
    position: 0,
    enabled: true,
    banner: { id: bannerId, enabled: true },
    ...o,
});
const config = (
    o: Partial<ResolvableConfiguration> & { items: ResolvableItem[] },
): ResolvableConfiguration => ({
    id: ++seq,
    enabled: true,
    allChannels: false,
    priority: 0,
    channelIds: [1],
    ...o,
});
const winner = (configs: ResolvableConfiguration[], channel = 1) =>
    resolveActiveItem(configs, channel, NOW)?.banner.id;

describe('resolveActiveItem', () => {
    it('prefers a channel-specific config over an all-channel one, even with lower priority', () => {
        const specific = config({ priority: 0, items: [item(10)] });
        const global = config({ allChannels: true, channelIds: [], priority: 99, items: [item(20)] });
        expect(winner([global, specific])).toBe(10);
    });

    it('falls back to the all-channel config when no channel-specific config applies', () => {
        const other = config({ channelIds: [2], items: [item(10)] });
        const global = config({ allChannels: true, channelIds: [], items: [item(20)] });
        expect(winner([other, global])).toBe(20);
        expect(winner([other])).toBeUndefined();
    });

    it('orders same-specificity configs by priority desc, then id asc', () => {
        const low = config({ priority: 1, items: [item(1)] });
        const high = config({ priority: 5, items: [item(2)] });
        const tieA = config({ id: 1000, priority: 5, items: [item(3)] });
        expect(winner([low, high])).toBe(2);
        expect(winner([tieA, high])).toBe(2); // high.id < 1000
    });

    it('skips disabled / scheduled-out items and disabled banners, in position order', () => {
        const c = config({
            items: [
                item(1, { position: 0, enabled: false }),
                item(2, { position: 1, startsAt: d('2026-07-01T00:00:00Z') }),
                item(3, { position: 2, endsAt: d('2026-06-01T00:00:00Z') }),
                { ...item(4, { position: 3 }), banner: { id: 4, enabled: false } },
                item(5, { position: 9 }),
                item(6, { position: 4 }),
            ],
        });
        expect(winner([c])).toBe(6);
    });

    it('continues to the next config when a config has no eligible item', () => {
        const empty = config({ priority: 9, items: [item(1, { enabled: false })] });
        const next = config({ priority: 1, items: [item(2)] });
        const global = config({ allChannels: true, channelIds: [], items: [item(3)] });
        expect(winner([empty, next, global])).toBe(2);
        expect(winner([empty, global])).toBe(3);
    });

    it('ignores disabled configs and configs outside their window', () => {
        const disabled = config({ enabled: false, items: [item(1)] });
        const future = config({ startsAt: d('2026-07-01T00:00:00Z'), items: [item(2)] });
        const ok = config({ priority: -1, items: [item(3)] });
        expect(winner([disabled, future, ok])).toBe(3);
    });

    it('treats the window as half-open: startsAt inclusive, endsAt exclusive', () => {
        const atStart = config({ startsAt: NOW, items: [item(1)] });
        const atEnd = config({ endsAt: NOW, items: [item(2)] });
        expect(winner([atStart])).toBe(1);
        expect(winner([atEnd])).toBeUndefined();
    });
});

describe('validateBannerConfiguration', () => {
    const ok = { allChannels: false, channelIds: [1] };

    it('accepts all-channels with no channels, or explicit channels', () => {
        expect(() => validateBannerConfiguration({ allChannels: true, channelIds: [] })).not.toThrow();
        expect(() => validateBannerConfiguration(ok)).not.toThrow();
    });

    it('rejects ambiguous channel assignment', () => {
        expect(() => validateBannerConfiguration({ allChannels: true, channelIds: [1] })).toThrow();
        expect(() => validateBannerConfiguration({ allChannels: false, channelIds: [] })).toThrow();
    });

    it('rejects startsAt >= endsAt on the configuration and on items', () => {
        const a = d('2026-01-01T00:00:00Z');
        const b = d('2026-02-01T00:00:00Z');
        expect(() => validateBannerConfiguration({ ...ok, startsAt: a, endsAt: b })).not.toThrow();
        expect(() => validateBannerConfiguration({ ...ok, startsAt: b, endsAt: a })).toThrow();
        expect(() => validateBannerConfiguration({ ...ok, startsAt: a, endsAt: a })).toThrow();
        expect(() => validateBannerConfiguration({ ...ok, items: [{ startsAt: b, endsAt: a }] })).toThrow();
    });
});
