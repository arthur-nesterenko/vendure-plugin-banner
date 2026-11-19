import { ID, UserInputError } from '@vendure/core';

export interface Schedulable {
    startsAt?: Date | null;
    endsAt?: Date | null;
}

export interface ResolvableItem extends Schedulable {
    id: ID;
    position: number;
    enabled: boolean;
    banner: { id: ID; enabled: boolean };
}

export interface ResolvableConfiguration extends Schedulable {
    id: ID;
    enabled: boolean;
    allChannels: boolean;
    priority: number;
    channelIds: ID[];
    items: ResolvableItem[];
}

const cmpId = (a: ID, b: ID) => (Number(a) - Number(b) || String(a).localeCompare(String(b)));

/** Half-open UTC window: startsAt <= now < endsAt. Missing bound = open. */
export function isWithinWindow({ startsAt, endsAt }: Schedulable, now: Date): boolean {
    const t = now.getTime();
    return (!startsAt || startsAt.getTime() <= t) && (!endsAt || t < endsAt.getTime());
}

/**
 * Pure resolution of the banner to show on `channelId` at `now`.
 * Channel-specific configs beat all-channel ones; then priority desc, id asc.
 * Within a config: items by position asc, id asc; first eligible wins, else
 * fall through to the next config. Returns the winning item or undefined.
 */
export function resolveActiveItem<C extends ResolvableConfiguration>(
    configs: C[],
    channelId: ID,
    now: Date,
): C['items'][number] | undefined {
    const applicable = configs
        .filter(
            c =>
                c.enabled &&
                isWithinWindow(c, now) &&
                (c.allChannels || c.channelIds.some(id => String(id) === String(channelId))),
        )
        .sort(
            (a, b) =>
                Number(a.allChannels) - Number(b.allChannels) || b.priority - a.priority || cmpId(a.id, b.id),
        );
    for (const config of applicable) {
        const item = [...config.items]
            .sort((a, b) => a.position - b.position || cmpId(a.id, b.id))
            .find(i => i.enabled && isWithinWindow(i, now) && i.banner.enabled);
        if (item) return item;
    }
    return undefined;
}

export interface ConfigurationValidationInput extends Schedulable {
    allChannels: boolean;
    channelIds: ID[];
    items?: Schedulable[];
}

/** Throws UserInputError on an invalid date range or ambiguous channel assignment. */
export function validateBannerConfiguration(input: ConfigurationValidationInput): void {
    const range = (s: Schedulable, what: string) => {
        if (s.startsAt && s.endsAt && s.startsAt.getTime() >= s.endsAt.getTime()) {
            throw new UserInputError(`${what}: startsAt must be before endsAt`);
        }
    };
    range(input, 'Configuration');
    input.items?.forEach((item, i) => range(item, `Item ${i + 1}`));
    if (input.allChannels && input.channelIds.length > 0) {
        throw new UserInputError('A configuration cannot be allChannels and also list channelIds');
    }
    if (!input.allChannels && input.channelIds.length === 0) {
        throw new UserInputError('A configuration must be allChannels or list at least one channel');
    }
}
