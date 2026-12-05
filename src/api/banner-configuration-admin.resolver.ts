import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, RequestContext, Transaction } from '@vendure/core';
import { BannerPermission } from '../banner-permissions';
import {
    BannerConfigurationService,
    SaveBannerConfigurationInput,
} from '../service/banner-configuration.service';

@Resolver()
export class BannerConfigurationAdminResolver {
    constructor(private readonly service: BannerConfigurationService) {}

    @Query()
    @Allow(BannerPermission.Read)
    bannerConfiguration(@Ctx() ctx: RequestContext, @Args() args: { channelId: string }) {
        return this.service.findByChannel(ctx, args.channelId);
    }

    @Transaction()
    @Mutation()
    @Allow(BannerPermission.Update)
    saveBannerConfiguration(
        @Ctx() ctx: RequestContext,
        @Args() args: { input: SaveBannerConfigurationInput },
    ) {
        return this.service.save(ctx, args.input);
    }
}
