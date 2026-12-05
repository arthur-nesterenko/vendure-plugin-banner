/** "UTC", "UTC+2", "UTC-3:30" for an offset in minutes east of UTC. */
export function formatUtcOffset(minutesEast: number): string {
    if (minutesEast === 0) return 'UTC';
    const abs = Math.abs(minutesEast);
    const minutes = abs % 60;
    return `UTC${minutesEast < 0 ? '-' : '+'}${Math.floor(abs / 60)}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/** The browser's zone as shown to the merchant, e.g. "Europe/Kyiv (UTC+2)". */
export function browserTimeZoneLabel(now = new Date()): string {
    const name = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const offset = formatUtcOffset(-now.getTimezoneOffset());
    return name ? `${name} (${offset})` : offset;
}
