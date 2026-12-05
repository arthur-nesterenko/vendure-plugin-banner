import { useLingui } from '@lingui/react/macro';
import { FullWidthPageBlock, Page, PageActionBar, PageLayout, PageTitle } from '@vendure/dashboard';
import { BannerConfiguration } from './banner-configuration';
import { BannerTabs } from './banner-tabs';

/** Second tab of the Banners page: what each channel shows. */
export function BannerConfigurationPage() {
    const { t } = useLingui();
    return (
        <Page pageId="banner-configuration">
            <PageTitle>{t`Banners`}</PageTitle>
            <PageActionBar>{null}</PageActionBar>
            <PageLayout>
                <FullWidthPageBlock blockId="tabs">
                    <BannerTabs />
                </FullWidthPageBlock>
                <FullWidthPageBlock blockId="configuration">
                    <BannerConfiguration />
                </FullWidthPageBlock>
            </PageLayout>
        </Page>
    );
}
