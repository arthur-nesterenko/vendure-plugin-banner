import { Trans, useLingui } from '@lingui/react/macro';
import {
    Alert,
    AlertDescription,
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertTitle,
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Input,
    api,
    useChannel,
} from '@vendure/dashboard';
import {
    DndContext,
    DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    SortableContext,
    arrayMove,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
    CircleAlertIcon,
    CopyIcon,
    ExternalLinkIcon,
    GripVerticalIcon,
    RadioIcon,
    TrashIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { graphql, type ResultOf } from '@/gql';
import { InfoHint } from './info-hint';
import { useRerenderAtNextBoundary } from './use-next-boundary';
import {
    copyRows,
    formatRelative,
    newerDraft,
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
import { browserTimeZoneLabel } from './time-zone';

const configurationDocument = graphql(`
    query GetBannerConfiguration($channelId: ID!) {
        bannerConfiguration(channelId: $channelId) {
            id
            items {
                id
                position
                startsAt
                endsAt
                banner {
                    id
                    name
                    enabled
                }
            }
        }
    }
`);

const bannerOptionsDocument = graphql(`
    query GetBannerOptions {
        banners {
            items {
                id
                name
                enabled
                sections {
                    asset {
                        preview
                    }
                }
            }
        }
    }
`);

const saveDocument = graphql(`
    mutation SaveBannerConfiguration($input: SaveBannerConfigurationInput!) {
        saveBannerConfiguration(input: $input) {
            id
        }
    }
`);

const DEFAULT_CHANNEL_CODE = '__default_channel__';

type Row = { bannerId: string; startsAt: string | null; endsAt: string | null };
type BannerOption = { id: string; name: string; enabled: boolean; preview?: string | null };

type Problem = { kind: 'incomplete' | 'order' | 'overlap'; first: string; second?: string };

/** Mirrors the server's save-time rules so the marketer sees problems before pressing Save. */
function findProblems(rows: Row[], name: (id: string) => string): Problem[] {
    const problems: Problem[] = [];
    const scheduled: Array<{ row: Row; start: number; end: number }> = [];
    for (const row of rows) {
        if (!row.startsAt !== !row.endsAt) {
            problems.push({ kind: 'incomplete', first: name(row.bannerId) });
        } else if (row.startsAt && row.endsAt) {
            const start = new Date(row.startsAt).getTime();
            const end = new Date(row.endsAt).getTime();
            if (start >= end) problems.push({ kind: 'order', first: name(row.bannerId) });
            else scheduled.push({ row, start, end });
        }
    }
    for (let a = 0; a < scheduled.length; a++) {
        for (let b = a + 1; b < scheduled.length; b++) {
            if (scheduled[a].start < scheduled[b].end && scheduled[b].start < scheduled[a].end) {
                problems.push({
                    kind: 'overlap',
                    first: name(scheduled[a].row.bannerId),
                    second: name(scheduled[b].row.bannerId),
                });
            }
        }
    }
    return problems;
}

export function BannerConfiguration() {
    const { t } = useLingui();
    const channelLabel = (code: string) => (code === DEFAULT_CHANNEL_CODE ? t`Default channel` : code);
    const { channels, activeChannel } = useChannel();
    const [selected, setSelected] = useState<string | undefined>(undefined);
    const current = channels.find(c => c.id === selected) ?? activeChannel ?? channels[0];

    return (
        <section aria-labelledby="banner-configuration-title" className="space-y-6">
            <div className="space-y-1">
                <h2 id="banner-configuration-title" className="flex items-center gap-1 text-lg font-semibold">
                    <Trans>Banner configuration</Trans>
                    <InfoHint>
                        <Trans>
                            This configuration decides which banner is active on each channel. Each channel
                            has its own setup. The banners are shared, so one banner can be used in several
                            channels. A channel with no banners shows nothing.
                        </Trans>
                    </InfoHint>
                </h2>
                <p className="text-sm text-muted-foreground">
                    <Trans>Choose which banner your storefront shows in each channel.</Trans>
                </p>
            </div>
            {channels.length > 1 ? (
                <div role="tablist" aria-label={t`Channel`} className="flex flex-wrap gap-2">
                    {channels.map(channel => (
                        <Button
                            key={channel.id}
                            role="tab"
                            type="button"
                            size="sm"
                            aria-selected={channel.id === current?.id}
                            variant={channel.id === current?.id ? 'default' : 'outline'}
                            onClick={() => setSelected(channel.id)}
                        >
                            {channelLabel(channel.code)}
                        </Button>
                    ))}
                </div>
            ) : null}
            {current && (
                <ChannelConfiguration
                    key={current.id}
                    channelId={current.id}
                    channelName={channelLabel(current.code)}
                />
            )}
        </section>
    );
}

function ChannelConfiguration({ channelId, channelName }: { channelId: string; channelName: string }) {
    // Edits made while a save was pending; the editor remounts after the save and starts from them.
    const carriedDraft = useRef<Row[] | undefined>(undefined);
    const configuration = useQuery({
        queryKey: ['banner-configuration', channelId],
        queryFn: () => api.query(configurationDocument, { channelId }),
    });
    const options = useQuery({
        queryKey: ['banner-options'],
        queryFn: () => api.query(bannerOptionsDocument),
    });
    if (!configuration.data || !options.data) return <p className="text-sm text-muted-foreground">…</p>;
    const banners: BannerOption[] = options.data.banners.items.map(b => ({
        id: b.id,
        name: b.name,
        enabled: b.enabled ?? true,
        preview: b.sections?.find(s => s.asset)?.asset?.preview,
    }));
    // Remount the editor with fresh draft state whenever the server data changes.
    return (
        <ConfigurationEditor
            key={configuration.dataUpdatedAt}
            channelId={channelId}
            channelName={channelName}
            banners={banners}
            saved={configuration.data.bannerConfiguration}
            carriedDraft={carriedDraft}
        />
    );
}

function ConfigurationEditor({
    channelId,
    channelName,
    banners,
    saved,
    carriedDraft,
}: {
    channelId: string;
    channelName: string;
    banners: BannerOption[];
    saved: ResultSaved;
    carriedDraft: { current: Row[] | undefined };
}) {
    const { t, i18n } = useLingui();
    const queryClient = useQueryClient();
    const bannerById = new Map(banners.map(b => [b.id, b]));
    const nameOf = (id: string) => bannerById.get(id)?.name ?? id;
    const withEnabled = (r: Row): Row & ScheduleItem => ({
        ...r,
        enabled: bannerById.get(r.bannerId)?.enabled ?? true,
    });
    const ordered = (list: Row[]) => {
        const { defaults, scheduled } = splitItems(list);
        return [...defaults, ...scheduled];
    };
    const initial: Row[] = ordered(
        (saved?.items ?? []).map(i => ({
            bannerId: i.banner.id,
            startsAt: i.startsAt ?? null,
            endsAt: i.endsAt ?? null,
        })),
    );
    const [rows, setRows] = useState<Row[]>(carriedDraft.current ?? initial);
    useEffect(() => {
        carriedDraft.current = undefined;
    }, [carriedDraft]);
    const rowsRef = useRef(rows);
    rowsRef.current = rows;
    const { channels } = useChannel();
    const [pendingCopy, setPendingCopy] = useState<
        { rows: Row[]; from: string; skipped: number } | undefined
    >();
    const [toAdd, setToAdd] = useState('');
    const [toSchedule, setToSchedule] = useState<Row>({ bannerId: '', startsAt: null, endsAt: null });
    const { defaults, scheduled } = splitItems(rows);

    useRerenderAtNextBoundary([...initial, ...rows].flatMap(r => [r.startsAt, r.endsAt]));
    const now = new Date();
    const timeZone = browserTimeZoneLabel();
    const dirty = JSON.stringify(ordered(rows)) !== JSON.stringify(initial);
    const problems = findProblems(rows, nameOf).map(({ kind, first, second = '' }) =>
        kind === 'incomplete'
            ? t`${first}: set both a start and an end date, or neither`
            : kind === 'order'
              ? t`${first}: the start must be before the end`
              : t`${first} and ${second} have overlapping dates`,
    );
    const available = banners.filter(b => !rows.some(r => r.bannerId === b.id));
    const date = (iso: string) =>
        new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
            new Date(iso),
        );

    // The summary always describes what is saved, i.e. what the storefront shows now.
    const savedItems = initial.map(withEnabled);
    const live = resolveLive(savedItems, now);
    const next = nextChange(savedItems, now);
    const liveId = dirty ? undefined : live?.item.bannerId;
    const firstDefaultId = defaults.map(withEnabled).find(r => r.enabled)?.bannerId;

    const channelLabel = (code: string) => (code === DEFAULT_CHANNEL_CODE ? t`Default channel` : code);
    const applyCopy = (copied: Row[], from: string, skipped: number) => {
        setRows(ordered(copied));
        setPendingCopy(undefined);
        const count = copied.length;
        toast.success(t`Banners copied from ${from}: ${count}. Press Save to keep them.`, {
            description:
                skipped > 0 ? t`Banners skipped because they no longer exist: ${skipped}` : undefined,
        });
    };
    // Loads the other channel's SAVED list into the draft. Nothing is saved until Save.
    const copyFrom = useMutation({
        mutationFn: async (source: { id: string; code: string }) => {
            const data = await api.query(configurationDocument, { channelId: source.id });
            const sourceRows: Row[] = (data.bannerConfiguration?.items ?? []).map(i => ({
                bannerId: i.banner.id,
                startsAt: i.startsAt ?? null,
                endsAt: i.endsAt ?? null,
            }));
            return {
                ...copyRows(sourceRows, new Set(banners.map(b => b.id))),
                from: channelLabel(source.code),
            };
        },
        onSuccess: ({ rows: copied, skipped, from }) => {
            if (copied.length === 0) {
                toast.info(t`${from} has no banners to copy.`);
            } else if (rows.length === 0) {
                applyCopy(copied, from, skipped);
            } else {
                setPendingCopy({ rows: copied, from, skipped });
            }
        },
        onError: err =>
            toast.error(t`Could not load the other channel`, {
                description: err instanceof Error ? err.message : undefined,
            }),
    });

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        const moved = arrayMove(
            defaults,
            defaults.findIndex(r => r.bannerId === active.id),
            defaults.findIndex(r => r.bannerId === over.id),
        );
        setRows([...moved, ...scheduled]);
    };
    const update = (bannerId: string, patch: Partial<Row>) =>
        setRows(current => current.map(r => (r.bannerId === bannerId ? { ...r, ...patch } : r)));
    const remove = (bannerId: string) => setRows(current => current.filter(r => r.bannerId !== bannerId));

    const save = useMutation({
        mutationFn: (submitted: Row[]) =>
            api.mutate(saveDocument, {
                input: {
                    channelId,
                    items: submitted.map(r => ({
                        bannerId: r.bannerId,
                        startsAt: r.startsAt,
                        endsAt: r.endsAt,
                    })),
                },
            }),
        onSuccess: async (_data, submitted) => {
            toast.success(t`Banner configuration saved`);
            carriedDraft.current = newerDraft(submitted, ordered(rowsRef.current));
            await queryClient.invalidateQueries({ queryKey: ['banner-configuration', channelId] });
        },
        onError: err =>
            toast.error(t`Could not save the banner configuration`, {
                description: err instanceof Error ? err.message : undefined,
            }),
    });

    const thumb = (id: string) =>
        bannerById.get(id)?.preview ? (
            <img
                src={`${bannerById.get(id)!.preview}?preset=tiny`}
                alt=""
                className="h-10 w-16 rounded object-cover"
            />
        ) : (
            <div className="h-10 w-16 rounded bg-muted" aria-hidden />
        );
    const disabledBadge = (id: string) =>
        bannerById.get(id)?.enabled === false && (
            <Badge variant="secondary">
                <Trans>Disabled</Trans>
            </Badge>
        );

    const endsLabel = t`Until (end not included)`;
    const liveName = live && nameOf(live.item.bannerId);
    const nextName =
        next &&
        (next.kind === 'starts' ? nameOf(next.item.bannerId) : next.next && nameOf(next.next.bannerId));
    const nextAt = next && date(next.at);
    const nextWhen = next && formatRelative(next.at, now, i18n.locale);
    const liveUntil = live?.scheduled && live.item.endsAt ? date(live.item.endsAt) : '';

    return (
        <>
            <div className="space-y-6">
                {channels.length > 1 && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        {channels
                            .filter(c => c.id !== channelId)
                            .map(c => (
                                <Button
                                    key={c.id}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={copyFrom.isPending}
                                    onClick={() => copyFrom.mutate(c)}
                                >
                                    <CopyIcon className="h-4 w-4" aria-hidden />
                                    <Trans>Copy from {channelLabel(c.code)}</Trans>
                                </Button>
                            ))}
                    </div>
                )}
                {live ? (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex flex-wrap items-center gap-3">
                                {thumb(live.item.bannerId)}
                                <RadioIcon className="h-4 w-4 text-primary" aria-hidden />
                                <span>
                                    <Trans>
                                        Live now on {channelName}: {liveName}
                                    </Trans>
                                </span>
                            </CardTitle>
                            <CardDescription>
                                {live.scheduled ? (
                                    <Trans>Scheduled banner, shown until {liveUntil}.</Trans>
                                ) : (
                                    <Trans>Default banner, first in the list.</Trans>
                                )}
                            </CardDescription>
                        </CardHeader>
                        {next && (
                            <CardContent>
                                <div className="rounded-md border-l-4 border-primary bg-muted px-3 py-2 text-sm">
                                    {next.kind === 'starts' ? (
                                        <Trans>
                                            <b>{nextName}</b> starts {nextWhen} ({nextAt}).
                                        </Trans>
                                    ) : nextName ? (
                                        <Trans>
                                            After that, <b>{nextName}</b> is shown.
                                        </Trans>
                                    ) : (
                                        <Trans>After that, no banner is shown.</Trans>
                                    )}
                                </div>
                            </CardContent>
                        )}
                    </Card>
                ) : (
                    <Alert variant="destructive">
                        <CircleAlertIcon />
                        <AlertTitle>
                            <Trans>Nothing is live on {channelName}</Trans>
                        </AlertTitle>
                        <AlertDescription>
                            <Trans>
                                The storefront shows no banner. Add an enabled default banner to fix this.
                            </Trans>
                            {next?.kind === 'starts' && (
                                <>
                                    {' '}
                                    <Trans>
                                        {nextName} starts {nextWhen} ({nextAt}).
                                    </Trans>
                                </>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {dirty && (
                    <p className="text-sm text-muted-foreground">
                        <Trans>Unsaved changes. The summary above shows what is live until you save.</Trans>
                    </p>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>
                            <Trans>Default banners</Trans>
                        </CardTitle>
                        <CardDescription>
                            <Trans>
                                The first enabled banner is shown. The others are backups. Drag to change the
                                order.
                            </Trans>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {defaults.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                                <Trans>No default banners yet.</Trans>
                            </p>
                        )}
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={onDragEnd}
                        >
                            <SortableContext
                                items={defaults.map(r => r.bannerId)}
                                strategy={verticalListSortingStrategy}
                            >
                                <ol className="space-y-2">
                                    {defaults.map(row => (
                                        <SortableRow
                                            key={row.bannerId}
                                            id={row.bannerId}
                                            live={row.bannerId === liveId}
                                        >
                                            {thumb(row.bannerId)}
                                            <div className="min-w-32 flex-1 space-y-1">
                                                <BannerLink id={row.bannerId} name={nameOf(row.bannerId)} />
                                                <div className="flex flex-wrap gap-1">
                                                    {disabledBadge(row.bannerId)}
                                                    {row.bannerId === liveId && (
                                                        <Badge>
                                                            <Trans>Live now</Trans>
                                                        </Badge>
                                                    )}
                                                    {row.bannerId !== liveId &&
                                                        bannerById.get(row.bannerId)?.enabled !== false &&
                                                        (row.bannerId === firstDefaultId ? (
                                                            <Badge variant="outline">
                                                                <Trans>First</Trans>
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline">
                                                                <Trans>Backup</Trans>
                                                            </Badge>
                                                        ))}
                                                </div>
                                            </div>
                                            <RemoveButton onClick={() => remove(row.bannerId)} />
                                        </SortableRow>
                                    ))}
                                </ol>
                            </SortableContext>
                        </DndContext>
                        <div className="flex flex-wrap items-center gap-2">
                            <BannerSelect value={toAdd} onChange={setToAdd} options={available} />
                            <Button
                                type="button"
                                variant="outline"
                                disabled={!toAdd}
                                onClick={() => {
                                    setRows(current => [
                                        ...current,
                                        { bannerId: toAdd, startsAt: null, endsAt: null },
                                    ]);
                                    setToAdd('');
                                }}
                            >
                                <Trans>Add default banner</Trans>
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-1">
                            <Trans>Scheduled banners</Trans>
                            <InfoHint>
                                <Trans>
                                    Dates are saved as exact moments, so the storefront switches at the same
                                    time everywhere. Scheduled banners cannot overlap, so their order does not
                                    matter.
                                </Trans>
                            </InfoHint>
                        </CardTitle>
                        <CardDescription>
                            <Trans>
                                A scheduled banner replaces the default banner between its start and end
                                dates. Times use your browser's time zone: {timeZone}.
                            </Trans>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {scheduled.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                                <Trans>No scheduled banners.</Trans>
                            </p>
                        )}
                        <ul className="space-y-2">
                            {scheduled.map(row => {
                                const isLive = row.bannerId === liveId;
                                const status =
                                    row.startsAt && row.endsAt
                                        ? now.getTime() < new Date(row.startsAt).getTime()
                                            ? 'upcoming'
                                            : now.getTime() < new Date(row.endsAt).getTime()
                                              ? 'open'
                                              : 'ended'
                                        : undefined;
                                return (
                                    <li
                                        key={row.bannerId}
                                        className={`flex flex-wrap items-center gap-3 rounded-md border bg-background p-2 ${isLive ? 'border-primary ring-2 ring-primary' : ''}`}
                                    >
                                        {thumb(row.bannerId)}
                                        <div className="min-w-32 flex-1 space-y-1">
                                            <BannerLink id={row.bannerId} name={nameOf(row.bannerId)} />
                                            <div className="flex flex-wrap gap-1">
                                                {disabledBadge(row.bannerId)}
                                                {isLive && (
                                                    <Badge>
                                                        <Trans>Live now</Trans>
                                                    </Badge>
                                                )}
                                                {!isLive && status === 'upcoming' && (
                                                    <Badge variant="outline">
                                                        <Trans>Upcoming</Trans>
                                                    </Badge>
                                                )}
                                                {!isLive && status === 'ended' && (
                                                    <Badge variant="secondary">
                                                        <Trans>Ended</Trans>
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                        <DateField
                                            label={t`Starts`}
                                            value={row.startsAt}
                                            onChange={v => update(row.bannerId, { startsAt: v })}
                                        />
                                        <DateField
                                            label={endsLabel}
                                            value={row.endsAt}
                                            onChange={v => update(row.bannerId, { endsAt: v })}
                                        />
                                        <RemoveButton onClick={() => remove(row.bannerId)} />
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="flex flex-wrap items-end gap-2">
                            <BannerSelect
                                value={toSchedule.bannerId}
                                onChange={bannerId => setToSchedule(s => ({ ...s, bannerId }))}
                                options={available}
                            />
                            <DateField
                                label={t`Starts`}
                                value={toSchedule.startsAt}
                                onChange={startsAt => setToSchedule(s => ({ ...s, startsAt }))}
                                onDatePicked={date =>
                                    // Suggest an end at 00:00 of the next day, unless one is set.
                                    setToSchedule(s => ({
                                        ...s,
                                        endsAt: s.endsAt ?? setLocalDate(null, nextDay(date)),
                                    }))
                                }
                            />
                            <DateField
                                label={endsLabel}
                                value={toSchedule.endsAt}
                                onChange={endsAt => setToSchedule(s => ({ ...s, endsAt }))}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                disabled={!toSchedule.bannerId || !toSchedule.startsAt || !toSchedule.endsAt}
                                onClick={() => {
                                    setRows(current => [...current, toSchedule]);
                                    setToSchedule({ bannerId: '', startsAt: null, endsAt: null });
                                }}
                            >
                                <Trans>Add scheduled banner</Trans>
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {problems.length > 0 && (
                    <ul role="alert" className="list-disc pl-5 text-sm text-destructive">
                        {problems.map(p => (
                            <li key={p}>{p}</li>
                        ))}
                    </ul>
                )}
                <Button
                    type="button"
                    disabled={!dirty || problems.length > 0 || save.isPending}
                    onClick={() => save.mutate(ordered(rows))}
                >
                    <Trans>Save changes</Trans>
                </Button>
            </div>
            <AlertDialog open={!!pendingCopy} onOpenChange={open => !open && setPendingCopy(undefined)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            <Trans>Replace the banners in {channelName}?</Trans>
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            <Trans>
                                This replaces the current default and scheduled banners with the saved ones
                                from {pendingCopy?.from}. Nothing is saved until you press Save.
                            </Trans>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            <Trans>Cancel</Trans>
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() =>
                                pendingCopy &&
                                applyCopy(pendingCopy.rows, pendingCopy.from, pendingCopy.skipped)
                            }
                        >
                            <Trans>Replace</Trans>
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

type ResultSaved = ResultOf<typeof configurationDocument>['bannerConfiguration'];

function BannerSelect({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (id: string) => void;
    options: BannerOption[];
}) {
    const { t } = useLingui();
    return (
        <select
            aria-label={t`Banner to add`}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={value}
            onChange={e => onChange(e.target.value)}
        >
            <option value="">{t`Choose a banner`}</option>
            {options.map(b => (
                <option key={b.id} value={b.id}>
                    {b.name}
                </option>
            ))}
        </select>
    );
}

/** Date input plus a 30-minute time select. An off-grid saved time stays selectable and is not rounded. */
function DateField({
    label,
    value,
    onChange,
    onDatePicked,
}: {
    label: string;
    value: string | null;
    onChange: (iso: string | null) => void;
    /** Lets the parent react when a date is chosen, for example to suggest an end. */
    onDatePicked?: (date: string) => void;
}) {
    const { t } = useLingui();
    const { date, time } = splitLocal(value);
    return (
        <div className="text-xs">
            <span>{label}</span>
            <div className="flex gap-1">
                <Input
                    type="date"
                    aria-label={t`${label}: date`}
                    value={date}
                    onChange={e => {
                        onChange(setLocalDate(value, e.target.value));
                        if (e.target.value) onDatePicked?.(e.target.value);
                    }}
                />
                <select
                    aria-label={t`${label}: time`}
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                    value={time}
                    disabled={!value}
                    onChange={e => onChange(setLocalTime(value, e.target.value))}
                >
                    {!value && <option value="">--:--</option>}
                    {timeOptions(time).map(o => (
                        <option key={o} value={o}>
                            {o}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}

// Opens in a new tab so unsaved edits on this screen are not lost.
function BannerLink({ id, name }: { id: string; name: string }) {
    const { t } = useLingui();
    return (
        <Link
            // The dashboard router is untyped for plugin routes (same cast as banner-list.tsx).
            {...({ to: '/banners/$id', params: { id } } as any)}
            target="_blank"
            rel="noreferrer"
            aria-label={t`Open banner ${name} in a new tab`}
            className="inline-flex items-center gap-1 font-medium hover:underline"
        >
            {name}
            <ExternalLinkIcon className="h-3 w-3 text-muted-foreground" aria-hidden />
        </Link>
    );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
    const { t } = useLingui();
    return (
        <Button
            type="button"
            size="icon"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={t`Remove from list`}
            onClick={onClick}
        >
            <TrashIcon className="h-4 w-4" />
        </Button>
    );
}

function SortableRow({ id, live, children }: { id: string; live: boolean; children: ReactNode }) {
    const { t } = useLingui();
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    return (
        <li
            ref={setNodeRef}
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
                opacity: isDragging ? 0.6 : 1,
            }}
            className={`flex flex-wrap items-center gap-3 rounded-md border bg-background p-2 ${live ? 'border-primary ring-2 ring-primary' : ''}`}
        >
            <Button
                type="button"
                size="icon"
                variant="ghost"
                className="cursor-grab"
                aria-label={t`Drag to reorder. Press space, then use the arrow keys.`}
                {...attributes}
                {...listeners}
            >
                <GripVerticalIcon className="h-4 w-4" />
            </Button>
            {children}
        </li>
    );
}
