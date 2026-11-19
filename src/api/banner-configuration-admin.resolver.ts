import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, RequestContext, Transaction } from '@vendure/core';
import { BannerPermission } from '../banner-permissions';
import { BannerConfigurationService } from '../service/banner-configuration.service';

@Resolver()
export class BannerConfigurationAdminResolver {
    constructor(private readonly service: BannerConfigurationService) {}

    @Query()
    @Allow(BannerPermission.Read)
    bannerConfigurations(@Ctx() ctx: RequestContext, @Args() args: { options?: any }) {
        return this.service.findAll(ctx, args.options);
    }

    @Query()
    @Allow(BannerPermission.Read)
    bannerConfiguration(@Ctx() ctx: RequestContext, @Args() args: { id: string }) {
        return this.service.findOne(ctx, args.id);
    }

    @Transaction()
    @Mutation()
    @Allow(BannerPermission.Create)
    createBannerConfiguration(@Ctx() ctx: RequestContext, @Args() args: { input: any }) {
        return this.service.create(ctx, args.input);
    }

    @Transaction()
    @Mutation()
    @Allow(BannerPermission.Update)
    updateBannerConfiguration(@Ctx() ctx: RequestContext, @Args() args: { input: { id: string } & any }) {
        const { id, ...rest } = args.input;
        return this.service.update(ctx, id, rest);
    }

    @Transaction()
    @Mutation()
    @Allow(BannerPermission.Delete)
    deleteBannerConfiguration(@Ctx() ctx: RequestContext, @Args() args: { id: string }) {
        return this.service.delete(ctx, args.id);
    }
}
