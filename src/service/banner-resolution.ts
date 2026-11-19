import { ID, UserInputError } from '@vendure/core';

export type BannerItemStatus =
    | 'ACTIVE'
    | 'SCHEDULED_OVERRIDE_ACTIVE'
    | 'UPCOMING'
    | 'EXPIRED'
    | 'QUEUED_FALLBACK'
    | 'BANNER_DISABLED';

export interface Schedule {
    startsAt?: Date | null;
    endsAt?: Date | null;
}

export interface ResolvableItem extends Schedule {
    id: ID;
    position: number;
    banner: { id: ID; enabled: boolean };
}

const byPosition = (a: ResolvableItem, b: ResolvableItem) =>
    a.position - b.position || Number(a.id) - Number(b.id);

const isScheduled = (s: Schedule) => !!(s.startsAt && s.endsAt);

/** Half-open UTC window: startsAt <= now < endsAt. */
export const isWithinWindow = (s: Schedule, now: Date): boolean =>
    isScheduled(s) && s.startsAt!.getTime() <= now.getTime() && now.getTime() < s.endsAt!.getTime();

/**
 * Single source of truth for "which banner is live" and each item's status.
 * 1. Only items whose banner is enabled are candidates.
 * 2. A scheduled item inside its window wins (lowest position if data is bad).
 * 3. Otherwise the first unscheduled candidate wins; out-of-window scheduled items are skipped.
 */
export function resolveItems<T extends ResolvableItem>(
    items: T[],
    now: Date,
): { active: T | undefined; statuses: Map<ID, BannerItemStatus> } {
    const sorted = [...items].sort(byPosition);
    const candidates = sorted.filter(i => i.banner.enabled);
    const active = candidates.find(i => isWithinWindow(i, now)) ?? candidates.find(i => !isScheduled(i));
    const statuses = new Map<ID, BannerItemStatus>();
    for (const item of sorted) {
        let status: BannerItemStatus;
        if (!item.banner.enabled) status = 'BANNER_DISABLED';
        else if (item === active) status = isScheduled(item) ? 'SCHEDULED_OVERRIDE_ACTIVE' : 'ACTIVE';
        else if (isScheduled(item) && !isWithinWindow(item, now)) {
            status = now.getTime() < item.startsAt!.getTime() ? 'UPCOMING' : 'EXPIRED';
        } else status = 'QUEUED_FALLBACK';
        statuses.set(item.id, status);
    }
    return { active, statuses };
}

export interface ItemValidationInput extends Schedule {
    bannerId: ID;
}

/** Save-time validation. Throws UserInputError with a message the marketer can act on. */
export function validateBannerItems(items: ItemValidationInput[]): void {
    const seen = new Set<string>();
    items.forEach((item, i) => {
        const label = `Banner ${i + 1}`;
        if (seen.has(String(item.bannerId))) {
            throw new UserInputError(`${label}: the same banner is listed twice`);
        }
        seen.add(String(item.bannerId));
        if (!item.startsAt !== !item.endsAt) {
            throw new UserInputError(`${label}: set both a start and an end date, or neither`);
        }
        if (item.startsAt && item.endsAt && item.startsAt.getTime() >= item.endsAt.getTime()) {
            throw new UserInputError(`${label}: the start date must be before the end date`);
        }
    });
    const scheduled = items.map((s, i) => ({ s, i })).filter(({ s }) => isScheduled(s));
    for (let a = 0; a < scheduled.length; a++) {
        for (let b = a + 1; b < scheduled.length; b++) {
            const x = scheduled[a].s;
            const y = scheduled[b].s;
            // half-open: back-to-back (x.endsAt == y.startsAt) is allowed
            if (x.startsAt!.getTime() < y.endsAt!.getTime() && y.startsAt!.getTime() < x.endsAt!.getTime()) {
                throw new UserInputError(
                    `Banner ${scheduled[a].i + 1} and banner ${scheduled[b].i + 1} have overlapping schedules`,
                );
            }
        }
    }
}
