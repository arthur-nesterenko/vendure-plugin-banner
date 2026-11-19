import { useLingui } from '@lingui/react/macro';
import { FullWidthPageBlock, Page, PageActionBar, PageLayout, PageTitle } from '@vendure/dashboard';
import { BannerChannelOrder } from './banner-channel-order';
import { BannerTabs } from './banner-tabs';

/** Second tab of the Banners page: the ordered list per channel. */
export function BannerChannelOrderPage() {
    const { t } = useLingui();
    return (
        <Page pageId="banner-channel-order">
            <PageTitle>{t`Banners`}</PageTitle>
            <PageActionBar>{null}</PageActionBar>
            <PageLayout>
                <FullWidthPageBlock blockId="tabs">
                    <BannerTabs />
                </FullWidthPageBlock>
                <FullWidthPageBlock blockId="channel-order">
                    <BannerChannelOrder />
                </FullWidthPageBlock>
            </PageLayout>
        </Page>
    );
}
