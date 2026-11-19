import { Trans, useLingui } from '@lingui/react/macro';
import { ActionBarItem, Badge, Button, DetailPageButton, ListPage } from '@vendure/dashboard';
import type { DashboardRouteDefinition } from '@vendure/dashboard';
import { useNavigate } from '@tanstack/react-router';
import { PlusIcon } from 'lucide-react';
import { graphql } from '@/gql';

const getConfigurationsDocument = graphql(`
    query GetBannerConfigurations($options: BannerConfigurationListOptions) {
        bannerConfigurations(options: $options) {
            items {
                id
                name
                enabled
                allChannels
                priority
                startsAt
                endsAt
                channels {
                    id
                    code
                }
                items {
                    id
                }
            }
            totalItems
        }
    }
`);

const deleteConfigurationDocument = graphql(`
    mutation DeleteBannerConfiguration($id: ID!) {
        deleteBannerConfiguration(id: $id)
    }
`);

export const bannerConfigurationList: DashboardRouteDefinition = {
    navMenuItem: {
        sectionId: 'marketing',
        id: 'banner-configurations',
        url: '/banner-configurations',
        title: 'Banner configurations',
    },
    path: '/banner-configurations',
    loader: () => ({ breadcrumb: 'Banner configurations' }),
    component: route => <BannerConfigurationListPage route={route} />,
};

function BannerConfigurationListPage({ route }: { route: any }) {
    const { t } = useLingui();
    const navigate = useNavigate();
    return (
        <ListPage
            pageId="banner-configuration-list"
            title={t`Banner configurations`}
            listQuery={getConfigurationsDocument}
            deleteMutation={deleteConfigurationDocument as any}
            route={route}
            customizeColumns={{
                name: {
                    cell: ({ row }) => <DetailPageButton id={row.original.id} label={row.original.name} />,
                },
                allChannels: {
                    header: t`Channels`,
                    cell: ({ row }) =>
                        row.original.allChannels ? (
                            <Badge variant="secondary">{t`All channels`}</Badge>
                        ) : (
                            row.original.channels.map(c => (
                                <Badge key={c.id} variant="outline" className="mr-1">
                                    {c.code}
                                </Badge>
                            ))
                        ),
                },
                items: {
                    header: t`Banners`,
                    cell: ({ row }) => <Badge variant="secondary">{row.original.items.length}</Badge>,
                },
                enabled: {
                    cell: ({ row }) => (
                        <Badge variant={row.original.enabled ? 'default' : 'secondary'}>
                            {row.original.enabled ? t`Enabled` : t`Disabled`}
                        </Badge>
                    ),
                },
            }}
            defaultVisibility={{ name: true, allChannels: true, priority: true, items: true, enabled: true }}
            defaultColumnOrder={['name', 'allChannels', 'priority', 'items', 'enabled']}
        >
            <ActionBarItem itemId="create-banner-configuration">
                <Button
                    className="cursor-pointer"
                    onClick={() =>
                        navigate({ to: '/banner-configurations/$id', params: { id: 'new' } } as any)
                    }
                >
                    <PlusIcon className="mr-2 h-4 w-4" />
                    <Trans>Create configuration</Trans>
                </Button>
            </ActionBarItem>
        </ListPage>
    );
}
