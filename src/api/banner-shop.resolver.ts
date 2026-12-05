import { Args, Query, Resolver } from '@nestjs/graphql';
import { Ctx, RelationPaths, Relations, RequestContext } from '@vendure/core';
import { QueryBannerArgs } from '../generated-shop-types';
import { Banner } from '../entities/banner.entity';
import { BannerService } from '../service/banner.service';
import { BannerConfigurationService } from '../service/banner-configuration.service';

@Resolver()
export class BannerShopResolver {
    constructor(
        private bannerService: BannerService,
        private configurationService: BannerConfigurationService,
    ) {}

    @Query()
    async activeBanner(@Ctx() ctx: RequestContext, @Relations(Banner) relations: RelationPaths<Banner>) {
        return this.configurationService.findActiveBanner(ctx, relations);
    }

    @Query()
    async banner(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryBannerArgs,
        @Relations(Banner) relations: RelationPaths<Banner>,
    ) {
        return this.bannerService.findOne(ctx, args.id, relations);
    }

    @Query()
    async bannerByName(
        @Ctx() ctx: RequestContext,
        @Args() args: { name: string },
        @Relations(Banner) relations: RelationPaths<Banner>,
    ) {
        return this.bannerService.findByName(ctx, args.name, relations);
    }
}
