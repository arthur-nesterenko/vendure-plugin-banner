import { Trans, useLingui } from '@lingui/react/macro';
import { Badge, Button, Input, api, useChannel } from '@vendure/dashboard';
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

/** Mirrors the server's save-time rules so the marketer sees problems before pressing Save. */
function findProblems(rows: Row[], name: (id: string) => string): string[] {
    const problems: string[] = [];
    const scheduled: Array<{ row: Row; start: number; end: number }> = [];
    for (const row of rows) {
        if (!row.startsAt !== !row.endsAt) {
            problems.push(`${name(row.bannerId)}: set both a start and an end date, or neither`);
        } else if (row.startsAt && row.endsAt) {
            const start = new Date(row.startsAt).getTime();
            const end = new Date(row.endsAt).getTime();
            if (start >= end) problems.push(`${name(row.bannerId)}: the start must be before the end`);
            else scheduled.push({ row, start, end });
        }
    }
    for (let a = 0; a < scheduled.length; a++) {
        for (let b = a + 1; b < scheduled.length; b++) {
            if (scheduled[a].start < scheduled[b].end && scheduled[b].start < scheduled[a].end) {
                problems.push(
                    `${name(scheduled[a].row.bannerId)} and ${name(scheduled[b].row.bannerId)} have overlapping dates`,
                );
            }
        }
    }
    return problems;
}

export function BannerChannelOrder() {
    const { t } = useLingui();
    const { channels, activeChannel } = useChannel();
    const [selected, setSelected] = useState<string | undefined>(undefined);
    const current = channels.find(c => c.id === selected) ?? activeChannel ?? channels[0];

    return (
        <section aria-labelledby="banner-order-title" className="space-y-4">
            <div>
                <h2 id="banner-order-title" className="text-lg font-semibold">
                    <Trans>Homepage banner order</Trans>
                </h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    <li>
                        <Trans>The first banner in the list is the default one.</Trans>
                    </li>
                    <li>
                        <Trans>
                            A banner with start and end dates replaces the default only between those dates,
                            then the default returns.
                        </Trans>
                    </li>
                    <li>
                        <Trans>To make a banner permanent, drag it to the first place.</Trans>
                    </li>
                    <li>
                        <Trans>The higher a banner sits in the list, the sooner it is shown.</Trans>
                    </li>
                    <li>
                        <Trans>
                            Disabling a banner in the list below removes it from the rotation. A channel
                            without a list shows no banner.
                        </Trans>
                    </li>
                </ul>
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
                            {channel.code}
                        </Button>
                    ))}
                </div>
            ) : (
                current && (
                    <p className="text-sm">
                        <Trans>Channel</Trans>: <strong>{current.code}</strong>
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

    const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
    const problems = findProblems(rows, nameOf);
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
        QUEUED_FALLBACK: t`Queued`,
        BANNER_DISABLED: t`Banner disabled`,
    };

    return (
        <div className="space-y-3">
            {rows.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    <Trans>No banners yet. Add one below. Until then this channel shows no banner.</Trans>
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
                                        {banner && !banner.enabled && (
                                            <Badge variant="secondary">{statusLabel.BANNER_DISABLED}</Badge>
                                        )}
                                        {status && status !== 'BANNER_DISABLED' && (
                                            <Badge
                                                variant={
                                                    status === 'ACTIVE' ||
                                                    status === 'SCHEDULED_OVERRIDE_ACTIVE'
                                                        ? 'default'
                                                        : 'outline'
                                                }
                                            >
                                                {statusLabel[status]}
                                            </Badge>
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
                    <Trans>Save to see which banner will be live.</Trans>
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
                        setRows(current => [...current, { bannerId: toAdd, startsAt: null, endsAt: null }]);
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
