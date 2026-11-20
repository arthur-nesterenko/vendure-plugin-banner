/** Pure helpers for the banner configuration screen. They mirror the server rules in `banner-resolution.ts`. */
export interface ScheduleItem {
    bannerId: string;
    enabled: boolean;
    startsAt: string | null;
    endsAt: string | null;
}

const time = (iso: string) => new Date(iso).getTime();

/** Dated banners have a window; the others are "default" banners. */
export const isScheduled = (i: Pick<ScheduleItem, 'startsAt' | 'endsAt'>) => !!(i.startsAt || i.endsAt);

const isOpen = (i: ScheduleItem, now: number) =>
    !!(i.startsAt && i.endsAt) && time(i.startsAt) <= now && now < time(i.endsAt);

/** Scheduled windows never overlap, so only the order of default banners matters. Scheduled ones sort by start. */
export function splitItems<T extends Pick<ScheduleItem, 'startsAt' | 'endsAt'>>(items: T[]) {
    const start = (i: T) => (i.startsAt ? time(i.startsAt) : Infinity);
    return {
        defaults: items.filter(i => !isScheduled(i)),
        scheduled: items.filter(isScheduled).sort((a, b) => start(a) - start(b)),
    };
}

/** What the storefront shows at `now`: an open window first, else the first enabled default. */
export function resolveLive<T extends ScheduleItem>(items: T[], now: Date) {
    const enabled = items.filter(i => i.enabled);
    const item = enabled.find(i => isOpen(i, now.getTime())) ?? enabled.find(i => !isScheduled(i));
    return item && { item, scheduled: isScheduled(item) };
}

export type NextChange<T> = { kind: 'starts'; at: string; item: T } | { kind: 'ends'; at: string; next?: T };

/** The next moment the live banner changes, or undefined when nothing will change. */
export function nextChange<T extends ScheduleItem>(items: T[], now: Date): NextChange<T> | undefined {
    const enabled = items.filter(i => i.enabled);
    const live = resolveLive(items, now);
    if (live?.scheduled) {
        const at = live.item.endsAt!;
        const next =
            enabled.find(i => isScheduled(i) && i.startsAt === at) ?? enabled.find(i => !isScheduled(i));
        return { kind: 'ends', at, next };
    }
    const upcoming = enabled
        .filter(i => i.startsAt && i.endsAt && time(i.startsAt) > now.getTime())
        .sort((a, b) => time(a.startsAt!) - time(b.startsAt!))[0];
    return upcoming && { kind: 'starts', at: upcoming.startsAt!, item: upcoming };
}

/** "in 3 days", "in 2 hours" in the given locale. */
export function formatRelative(iso: string, now: Date, locale: string): string {
    const minutes = Math.max(1, Math.round((time(iso) - now.getTime()) / 60000));
    const [value, unit] =
        minutes >= 2880
            ? ([Math.round(minutes / 1440), 'day'] as const)
            : minutes >= 120
              ? ([Math.round(minutes / 60), 'hour'] as const)
              : ([minutes, 'minute'] as const);
    return new Intl.RelativeTimeFormat(locale, { numeric: 'always' }).format(value, unit);
}
