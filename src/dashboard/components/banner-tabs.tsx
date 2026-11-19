import { useLingui } from '@lingui/react/macro';
import { Tabs, TabsList, TabsTrigger } from '@vendure/dashboard';
import { useNavigate, useSearch } from '@tanstack/react-router';

/** Search-param value for the second tab; the first tab is the default and leaves the URL clean. */
export const ORDER_TAB = 'order';

/** Tab bar shared by both tabs of the Banners page. The active tab lives in the URL (`?tab=order`). */
export function BannerTabs() {
    const { t } = useLingui();
    const { tab } = useSearch({ strict: false }) as { tab?: string };
    const navigate = useNavigate();
    return (
        <Tabs
            value={tab === ORDER_TAB ? ORDER_TAB : 'banners'}
            onValueChange={next =>
                navigate({
                    search: (prev: Record<string, unknown>) => ({
                        ...prev,
                        tab: next === ORDER_TAB ? ORDER_TAB : undefined,
                    }),
                } as never)
            }
        >
            <TabsList aria-label={t`Banner sections`}>
                <TabsTrigger value="banners">{t`Banners`}</TabsTrigger>
                <TabsTrigger value={ORDER_TAB}>{t`Order by channel`}</TabsTrigger>
            </TabsList>
        </Tabs>
    );
}
