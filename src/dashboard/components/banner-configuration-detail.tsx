import { Trans, useLingui } from '@lingui/react/macro';
import {
    ActionBarItem,
    Button,
    DetailFormGrid,
    FormFieldWrapper,
    Input,
    Page,
    PageActionBar,
    PageBlock,
    PageLayout,
    PageTitle,
    Switch,
    api,
    detailPageRouteLoader,
    useChannel,
    useDetailPage,
} from '@vendure/dashboard';
import type { DashboardRouteDefinition } from '@vendure/dashboard';
import { AnyRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { useFieldArray } from 'react-hook-form';
import { toast } from 'sonner';
import { graphql } from '@/gql';

const detailDocument = graphql(`
    query GetBannerConfigurationDetail($id: ID!) {
        bannerConfiguration(id: $id) {
            id
            name
            enabled
            allChannels
            priority
            startsAt
            endsAt
            channels {
                id
            }
            items {
                id
                enabled
                startsAt
                endsAt
                banner {
                    id
                    name
                }
            }
        }
    }
`);

const createDocument = graphql(`
    mutation CreateBannerConfiguration($input: CreateBannerConfigurationInput!) {
        createBannerConfiguration(input: $input) {
            id
            name
            enabled
            allChannels
            priority
            startsAt
            endsAt
            channels {
                id
            }
            items {
                id
                enabled
                startsAt
                endsAt
                banner {
                    id
                    name
                }
            }
        }
    }
`);

const updateDocument = graphql(`
    mutation UpdateBannerConfiguration($input: UpdateBannerConfigurationInput!) {
        updateBannerConfiguration(input: $input) {
            id
            name
            enabled
            allChannels
            priority
            startsAt
            endsAt
            channels {
                id
            }
            items {
                id
                enabled
                startsAt
                endsAt
                banner {
                    id
                    name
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
            }
        }
    }
`);

export const bannerConfigurationDetail: DashboardRouteDefinition = {
    path: '/banner-configurations/$id',
    loader: detailPageRouteLoader<typeof detailDocument>({
        queryDocument: detailDocument,
        breadcrumb: (isNew, entity) => [
            { path: '/banner-configurations', label: 'Banner configurations' },
            isNew ? 'New configuration' : entity?.name || '',
        ],
    }),
    component: route => <BannerConfigurationDetailPage route={route} />,
};

// <input type="datetime-local"> works in local time; the API stores UTC ISO strings.
const toLocalInput = (iso?: string | null) =>
    iso
        ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 16)
        : '';
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

function BannerConfigurationDetailPage({ route }: { route: AnyRoute }) {
    const { t } = useLingui();
    const params = route.useParams();
    const navigate = useNavigate();
    const { channels } = useChannel();
    const creating = params.id === 'new';
    const { data: bannerData } = useQuery({
        queryKey: ['banner-options'],
        queryFn: () => api.query(bannerOptionsDocument),
    });
    const banners = bannerData?.banners.items ?? [];

    const { form, submitHandler, entity, isPending, resetForm, refreshEntity } = useDetailPage<
        typeof detailDocument,
        typeof createDocument,
        typeof updateDocument
    >({
        queryDocument: detailDocument,
        createDocument,
        updateDocument,
        setValuesForUpdate: (config: any) => ({
            id: config?.id ?? '',
            name: config?.name ?? '',
            enabled: config?.enabled ?? true,
            allChannels: config?.allChannels ?? true,
            priority: config?.priority ?? 0,
            startsAt: config?.startsAt ?? null,
            endsAt: config?.endsAt ?? null,
            channelIds: (config?.channels ?? []).map((c: any) => c.id),
            items: (config?.items ?? []).map((i: any) => ({
                bannerId: i.banner.id,
                enabled: i.enabled,
                startsAt: i.startsAt ?? null,
                endsAt: i.endsAt ?? null,
            })),
        }),
        params: { id: params.id },
        onSuccess: async (data: any) => {
            toast.success(creating ? t`Configuration created` : t`Configuration updated`);
            resetForm();
            if (creating && data?.id) {
                await navigate({ to: '/banner-configurations/$id', params: { id: data.id } } as any);
            } else {
                await refreshEntity();
            }
        },
        onError: err => {
            toast.error(t`Failed to save configuration`, {
                description: err instanceof Error ? err.message : t`Unknown error`,
            });
        },
    });

    const items = useFieldArray({ control: form.control, name: 'items' as never });
    const allChannels = form.watch('allChannels' as never) as unknown as boolean;
    const channelIds = (form.watch('channelIds' as never) as unknown as string[]) ?? [];
    const { isDirty, isValid } = form.formState;

    return (
        <Page pageId="banner-configuration-detail" form={form} submitHandler={submitHandler}>
            <PageTitle>{creating ? <Trans>New configuration</Trans> : entity?.name || ''}</PageTitle>
            <PageActionBar>
                <ActionBarItem itemId="save-banner-configuration">
                    <Button type="submit" disabled={!isDirty || !isValid || isPending}>
                        {creating ? <Trans>Create</Trans> : <Trans>Update</Trans>}
                    </Button>
                </ActionBarItem>
            </PageActionBar>
            <PageLayout>
                <PageBlock column="main" blockId="main-form">
                    <DetailFormGrid>
                        <FormFieldWrapper
                            control={form.control}
                            name="name"
                            label={<Trans>Name</Trans>}
                            render={({ field }) => <Input {...field} />}
                        />
                        <FormFieldWrapper
                            control={form.control}
                            name="priority"
                            label={<Trans>Priority</Trans>}
                            description={
                                <Trans>Higher priority wins among configurations with the same scope.</Trans>
                            }
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    value={field.value ?? 0}
                                    onChange={e => field.onChange(Number(e.target.value))}
                                />
                            )}
                        />
                        <FormFieldWrapper
                            control={form.control}
                            name="enabled"
                            label={<Trans>Enabled</Trans>}
                            render={({ field }) => (
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                            )}
                        />
                        <FormFieldWrapper
                            control={form.control}
                            name="startsAt"
                            label={<Trans>Starts at (optional)</Trans>}
                            render={({ field }) => (
                                <Input
                                    type="datetime-local"
                                    value={toLocalInput(field.value)}
                                    onChange={e => field.onChange(fromLocalInput(e.target.value))}
                                />
                            )}
                        />
                        <FormFieldWrapper
                            control={form.control}
                            name="endsAt"
                            label={<Trans>Ends at (optional)</Trans>}
                            render={({ field }) => (
                                <Input
                                    type="datetime-local"
                                    value={toLocalInput(field.value)}
                                    onChange={e => field.onChange(fromLocalInput(e.target.value))}
                                />
                            )}
                        />
                    </DetailFormGrid>
                </PageBlock>
                <PageBlock column="main" blockId="channels">
                    <FormFieldWrapper
                        control={form.control}
                        name="allChannels"
                        label={<Trans>All channels (fallback)</Trans>}
                        render={({ field }) => (
                            <Switch
                                checked={field.value}
                                onCheckedChange={checked => {
                                    field.onChange(checked);
                                    if (checked)
                                        form.setValue('channelIds' as never, [] as never, {
                                            shouldDirty: true,
                                        });
                                }}
                            />
                        )}
                    />
                    {!allChannels && (
                        <div className="mt-3 flex flex-wrap gap-4">
                            {channels.map(channel => (
                                <label key={channel.id} className="flex items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={channelIds.includes(channel.id)}
                                        onChange={e =>
                                            form.setValue(
                                                'channelIds' as never,
                                                (e.target.checked
                                                    ? [...channelIds, channel.id]
                                                    : channelIds.filter(id => id !== channel.id)) as never,
                                                { shouldDirty: true },
                                            )
                                        }
                                    />
                                    {channel.code}
                                </label>
                            ))}
                        </div>
                    )}
                </PageBlock>
                <PageBlock column="main" blockId="items">
                    <p className="mb-2 text-sm text-muted-foreground">
                        <Trans>
                            The first enabled, in-schedule banner from the top of this list is shown.
                        </Trans>
                    </p>
                    {items.fields.map((item, index) => (
                        <div
                            key={item.id}
                            className="mb-2 flex flex-wrap items-center gap-2 rounded border p-2"
                        >
                            <select
                                className="h-9 rounded-md border bg-background px-2 text-sm"
                                {...form.register(`items.${index}.bannerId` as never)}
                            >
                                <option value="">{t`Select banner`}</option>
                                {banners.map(b => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                            <FormFieldWrapper
                                control={form.control}
                                name={`items.${index}.enabled` as never}
                                label={<Trans>Enabled</Trans>}
                                render={({ field }) => (
                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                )}
                            />
                            {(['startsAt', 'endsAt'] as const).map(key => (
                                <FormFieldWrapper
                                    key={key}
                                    control={form.control}
                                    name={`items.${index}.${key}` as never}
                                    label={
                                        key === 'startsAt' ? <Trans>Starts at</Trans> : <Trans>Ends at</Trans>
                                    }
                                    render={({ field }) => (
                                        <Input
                                            type="datetime-local"
                                            value={toLocalInput(field.value)}
                                            onChange={e => field.onChange(fromLocalInput(e.target.value))}
                                        />
                                    )}
                                />
                            ))}
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={index === 0}
                                onClick={() => items.move(index, index - 1)}
                            >
                                <ArrowUpIcon className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={index === items.fields.length - 1}
                                onClick={() => items.move(index, index + 1)}
                            >
                                <ArrowDownIcon className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => items.remove(index)}
                            >
                                <TrashIcon className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                            items.append({
                                bannerId: '',
                                enabled: true,
                                startsAt: null,
                                endsAt: null,
                            } as never)
                        }
                    >
                        <PlusIcon className="mr-2 h-4 w-4" />
                        <Trans>Add banner</Trans>
                    </Button>
                </PageBlock>
            </PageLayout>
        </Page>
    );
}
