import { defineDashboardExtension } from '@vendure/dashboard';
import { bannerList } from './components/banner-list';
import { bannerDetail } from './components/banner-detail';
import { BannerConfigurationBlock } from './components/banner-configuration-block';

defineDashboardExtension({
    routes: [bannerList, bannerDetail],
    pageBlocks: [
        {
            id: 'banner-configuration',
            location: {
                pageId: 'banner-list',
                position: { blockId: 'list-table', order: 'before' },
                column: 'full',
            },
            component: BannerConfigurationBlock,
        },
    ],
});
