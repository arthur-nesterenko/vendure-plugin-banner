import { defineDashboardExtension } from '@vendure/dashboard';
import { bannerList } from './components/banner-list';
import { bannerDetail } from './components/banner-detail';
import { bannerConfigurationList } from './components/banner-configuration-list';
import { bannerConfigurationDetail } from './components/banner-configuration-detail';

defineDashboardExtension({
    routes: [bannerList, bannerDetail, bannerConfigurationList, bannerConfigurationDetail],
});
