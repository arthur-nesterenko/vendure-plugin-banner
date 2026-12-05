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

const pad = (n: number) => String(n).padStart(2, '0');

/** 00:00, 00:30 ... 23:30. The UI offers these only; the server accepts any minute. */
export const GRID_TIMES = Array.from(
    { length: 48 },
    (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`,
);

/** Local date ("YYYY-MM-DD") and time ("HH:MM") of a stored UTC instant. Empty strings for null. */
export function splitLocal(iso: string | null): { date: string; time: string } {
    if (!iso) return { date: '', time: '' };
    const d = new Date(iso);
    return {
        date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
}

/** Grid times, plus the current value when it is off-grid (for example 14:43), so it is never rounded away. */
export function timeOptions(current: string): string[] {
    return !current || GRID_TIMES.includes(current) ? GRID_TIMES : [...GRID_TIMES, current].sort();
}

/**
 * Sets the local date and keeps the time of day (even an off-grid one, with its seconds).
 * Without a stored value the time is 00:00. An empty date clears the value.
 */
export function setLocalDate(iso: string | null, date: string): string | null {
    if (!date) return null;
    const [y, m, d] = date.split('-').map(Number);
    const result = iso ? new Date(iso) : new Date(y, m - 1, d);
    result.setFullYear(y, m - 1, d);
    return result.toISOString();
}

/** Sets the local time of day ("HH:MM"). Does nothing without a stored value. */
export function setLocalTime(iso: string | null, time: string): string | null {
    if (!iso || !time) return iso;
    const [h, m] = time.split(':').map(Number);
    const result = new Date(iso);
    result.setHours(h, m, 0, 0);
    return result.toISOString();
}

/** The next calendar day of a "YYYY-MM-DD" date. */
export function nextDay(date: string): string {
    const [y, m, d] = date.split('-').map(Number);
    return splitLocal(new Date(y, m - 1, d + 1).toISOString()).date;
}

/**
 * Rows to copy from another channel's saved list. Banners are global, so a row is valid
 * for any channel as long as its banner still exists. Others are skipped and counted.
 * The result replaces the target list; it never merges with it.
 */
export function copyRows<R extends { bannerId: string }>(source: R[], existingBannerIds: Set<string>) {
    const rows = source.filter(r => existingBannerIds.has(r.bannerId));
    return { rows, skipped: source.length - rows.length };
}

/** The earliest start or end after `nowMs` (epoch ms), or undefined when none is left. */
export function nextBoundary(times: Array<string | null>, nowMs: number): number | undefined {
    const future = times
        .filter((t): t is string => !!t)
        .map(time)
        .filter(t => t > nowMs);
    return future.length ? Math.min(...future) : undefined;
}

/** The draft to keep after a save: `current` when it was edited since `submitted` was sent, else undefined. */
export function newerDraft<T>(submitted: T[], current: T[]): T[] | undefined {
    return JSON.stringify(submitted) === JSON.stringify(current) ? undefined : current;
}
