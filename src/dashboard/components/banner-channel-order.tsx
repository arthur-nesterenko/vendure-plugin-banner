import { Trans, useLingui } from '@lingui/react/macro';
import {
    Badge,
    Button,
    Input,
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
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
import { GripVerticalIcon, TrashIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { graphql, type ResultOf } from '@/gql';
import { InfoHint } from './info-hint';
import { browserTimeZoneLabel } from './time-zone';

const configurationDocument = graphql(`
    query GetBannerConfiguration($channelId: ID!) {
        bannerConfiguration(channelId: $channelId) {
            id
            activeItemId
            items {
                id
                position
                startsAt
                endsAt
                status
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

// <input type="datetime-local"> is local time; the API stores UTC ISO strings.
const toLocalInput = (iso: string | null) =>
    iso
        ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 16)
        : '';
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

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

export function BannerChannelOrder() {
    const { t } = useLingui();
    const channelLabel = (code: string) => (code === DEFAULT_CHANNEL_CODE ? t`Default channel` : code);
    const { channels, activeChannel } = useChannel();
    const [selected, setSelected] = useState<string | undefined>(undefined);
    const current = channels.find(c => c.id === selected) ?? activeChannel ?? channels[0];

    return (
        <section aria-labelledby="banner-order-title" className="space-y-4">
            <div className="space-y-1">
                <h2 id="banner-order-title" className="flex items-center gap-1 text-lg font-semibold">
                    <Trans>Homepage banner order</Trans>
                    <InfoHint>
                        <Trans>
                            Each channel has its own list. The banners themselves are shared, so the same
                            banner can be in several lists. A channel without a saved list shows no banner.
                        </Trans>
                    </InfoHint>
                </h2>
                <p className="text-sm text-muted-foreground">
                    <Trans>
                        The storefront shows the first active banner in this list; a scheduled banner replaces
                        it while its dates are open.
                    </Trans>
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
            ) : (
                current && (
                    <p className="text-sm">
                        <Trans>Channel</Trans>: <strong>{channelLabel(current.code)}</strong>
                    </p>
                )
            )}
            {current && <ChannelConfiguration key={current.id} channelId={current.id} />}
        </section>
    );
}

function ChannelConfiguration({ channelId }: { channelId: string }) {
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
    const saved = configuration.data.bannerConfiguration;
    // Remount the editor with fresh draft state whenever the server data changes.
    return (
        <ConfigurationEditor
            key={configuration.dataUpdatedAt}
            channelId={channelId}
            banners={banners}
            saved={saved}
        />
    );
}

function ConfigurationEditor({
    channelId,
    banners,
    saved,
}: {
    channelId: string;
    banners: BannerOption[];
    saved: ResultSaved;
}) {
    const { t } = useLingui();
    const queryClient = useQueryClient();
    const initial: Row[] = (saved?.items ?? []).map(i => ({
        bannerId: i.banner.id,
        startsAt: i.startsAt ?? null,
        endsAt: i.endsAt ?? null,
    }));
    const [rows, setRows] = useState<Row[]>(initial);
    const [toAdd, setToAdd] = useState('');
    const statusByBanner = new Map<string, string>((saved?.items ?? []).map(i => [i.banner.id, i.status]));
    const activeBannerId = saved?.items.find(i => i.id === saved.activeItemId)?.banner.id;
    const bannerById = new Map(banners.map(b => [b.id, b]));
    const nameOf = (id: string) => bannerById.get(id)?.name ?? id;

    const timeZone = browserTimeZoneLabel();
    const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
    const problems = findProblems(rows, nameOf).map(({ kind, first, second = '' }) =>
        kind === 'incomplete'
            ? t`${first}: set both a start and an end date, or neither`
            : kind === 'order'
              ? t`${first}: the start must be before the end`
              : t`${first} and ${second} have overlapping dates`,
    );
    const available = banners.filter(b => !rows.some(r => r.bannerId === b.id));

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        setRows(current =>
            arrayMove(
                current,
                current.findIndex(r => r.bannerId === active.id),
                current.findIndex(r => r.bannerId === over.id),
            ),
        );
    };
    const update = (bannerId: string, patch: Partial<Row>) =>
        setRows(current => current.map(r => (r.bannerId === bannerId ? { ...r, ...patch } : r)));

    const save = useMutation({
        mutationFn: () =>
            api.mutate(saveDocument, {
                input: {
                    channelId,
                    items: rows.map(r => ({ bannerId: r.bannerId, startsAt: r.startsAt, endsAt: r.endsAt })),
                },
            }),
        onSuccess: async () => {
            toast.success(t`Banner order saved`);
            await queryClient.invalidateQueries({ queryKey: ['banner-configuration', channelId] });
        },
        onError: err =>
            toast.error(t`Could not save the banner order`, {
                description: err instanceof Error ? err.message : undefined,
            }),
    });

    const statusLabel: Record<string, string> = {
        ACTIVE: t`Live now`,
        SCHEDULED_OVERRIDE_ACTIVE: t`Live now (scheduled)`,
        UPCOMING: t`Upcoming`,
        EXPIRED: t`Expired`,
        QUEUED_FALLBACK: t`Next in line`,
        BANNER_DISABLED: t`Banner disabled`,
    };
    const statusHelp: Record<string, string> = {
        ACTIVE: t`Shown on the storefront right now.`,
        SCHEDULED_OVERRIDE_ACTIVE: t`Shown right now because its dates are open. The first banner returns after the end date.`,
        UPCOMING: t`Not shown yet. It replaces the first banner from its start date.`,
        EXPIRED: t`Its end date has passed, so it is no longer shown. Remove it or set new dates.`,
        QUEUED_FALLBACK: t`Not shown right now. It becomes the live banner if the ones before it end or are switched off.`,
        BANNER_DISABLED: t`Switched off on the Banners tab, so it is skipped here until you enable it.`,
    };
    const withHelp = (key: string, variant: 'default' | 'secondary' | 'outline') => (
        <Tooltip>
            <TooltipTrigger render={<Badge tabIndex={0} variant={variant} />}>
                {statusLabel[key]}
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{statusHelp[key]}</TooltipContent>
        </Tooltip>
    );

    return (
        <TooltipProvider>
            <div className="space-y-3">
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Trans>Optional dates use your browser's time zone: {timeZone}.</Trans>
                    <InfoHint>
                        <Trans>
                            Set both a start and an end date to schedule a banner, or leave both empty. Dates
                            are saved as exact moments, so the storefront switches at the same instant
                            everywhere; an admin in another time zone sees the same dates in their own local
                            time.
                        </Trans>
                    </InfoHint>
                </p>
                {rows.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        <Trans>
                            No banners in this channel's list yet. Until you add one and save, the storefront
                            shows no banner for this channel.
                        </Trans>
                    </p>
                )}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={rows.map(r => r.bannerId)} strategy={verticalListSortingStrategy}>
                        <ol className="space-y-2">
                            {rows.map(row => {
                                const banner = bannerById.get(row.bannerId);
                                const status = dirty ? undefined : statusByBanner.get(row.bannerId);
                                return (
                                    <SortableRow
                                        key={row.bannerId}
                                        id={row.bannerId}
                                        live={!dirty && row.bannerId === activeBannerId}
                                    >
                                        {banner?.preview ? (
                                            <img
                                                src={`${banner.preview}?preset=tiny`}
                                                alt=""
                                                className="h-10 w-16 rounded object-cover"
                                            />
                                        ) : (
                                            <div className="h-10 w-16 rounded bg-muted" aria-hidden />
                                        )}
                                        <div className="min-w-32 flex-1">
                                            <div className="font-medium">{nameOf(row.bannerId)}</div>
                                            {banner &&
                                                !banner.enabled &&
                                                withHelp('BANNER_DISABLED', 'secondary')}
                                            {status &&
                                                status !== 'BANNER_DISABLED' &&
                                                withHelp(
                                                    status,
                                                    status === 'ACTIVE' ||
                                                        status === 'SCHEDULED_OVERRIDE_ACTIVE'
                                                        ? 'default'
                                                        : 'outline',
                                                )}
                                        </div>
                                        <label className="text-xs">
                                            <Trans>Starts</Trans>
                                            <Input
                                                type="datetime-local"
                                                value={toLocalInput(row.startsAt)}
                                                onChange={e =>
                                                    update(row.bannerId, {
                                                        startsAt: fromLocalInput(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>
                                        <label className="text-xs">
                                            <Trans>Ends</Trans>
                                            <Input
                                                type="datetime-local"
                                                value={toLocalInput(row.endsAt)}
                                                onChange={e =>
                                                    update(row.bannerId, {
                                                        endsAt: fromLocalInput(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            aria-label={t`Remove from list`}
                                            onClick={() =>
                                                setRows(current =>
                                                    current.filter(r => r.bannerId !== row.bannerId),
                                                )
                                            }
                                        >
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </SortableRow>
                                );
                            })}
                        </ol>
                    </SortableContext>
                </DndContext>

                {dirty && (
                    <p className="text-sm text-muted-foreground">
                        <Trans>Unsaved changes. Save to see which banner will be live.</Trans>
                    </p>
                )}
                {problems.length > 0 && (
                    <ul role="alert" className="list-disc pl-5 text-sm text-destructive">
                        {problems.map(p => (
                            <li key={p}>{p}</li>
                        ))}
                    </ul>
                )}

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label={t`Banner to add`}
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={toAdd}
                        onChange={e => setToAdd(e.target.value)}
                    >
                        <option value="">{t`Choose a banner`}</option>
                        {available.map(b => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                    </select>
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
                        <Trans>Add banner</Trans>
                    </Button>
                    <Button
                        type="button"
                        disabled={!dirty || problems.length > 0 || save.isPending}
                        onClick={() => save.mutate()}
                    >
                        <Trans>Save order</Trans>
                    </Button>
                </div>
            </div>
        </TooltipProvider>
    );
}

type ResultSaved = ResultOf<typeof configurationDocument>['bannerConfiguration'];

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
