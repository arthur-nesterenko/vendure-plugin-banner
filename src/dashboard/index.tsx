import { defineDashboardExtension } from '@vendure/dashboard';
import { bannerList } from './components/banner-list';
import { bannerDetail } from './components/banner-detail';
import { BannerTabs } from './components/banner-tabs';

defineDashboardExtension({
    routes: [bannerList, bannerDetail],
    // Tab bar above the banners table. The second tab renders its own page (see banner-list.tsx).
    pageBlocks: [
        {
            id: 'banner-tabs',
            location: {
                pageId: 'banner-list',
                position: { blockId: 'list-table', order: 'before' },
                column: 'full',
            },
            component: BannerTabs,
        },
    ],
});
