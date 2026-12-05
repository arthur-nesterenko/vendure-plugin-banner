import { Injectable } from '@nestjs/common';
import {
    Channel,
    EventBus,
    ID,
    RelationPaths,
    RequestContext,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { Banner } from '../entities/banner.entity';
import { BannerConfiguration } from '../entities/banner-configuration.entity';
import { BannerConfigurationItem } from '../entities/banner-configuration-item.entity';
import { BannerConfigurationEvent } from '../events/banner-configuration.event';
import { BannerService } from './banner.service';
import { BannerItemStatus, resolveItems, validateBannerItems } from './banner-resolution';

export interface SaveBannerConfigurationInput {
    channelId: ID;
    items: Array<{ bannerId: ID; startsAt?: Date | null; endsAt?: Date | null }>;
}

export type BannerConfigurationView = BannerConfiguration & {
    activeItemId: ID | null;
    items: Array<BannerConfigurationItem & { status: BannerItemStatus }>;
};

const RELATIONS = ['channel', 'items', 'items.banner'];
const SECTION_RELATIONS = [
    'sections',
    'sections.translations',
    'sections.product',
    'sections.collection',
] as RelationPaths<Banner>;
// TypeORM supports row locks on these only; sqlite/sqljs (tests, dev) serialise writes anyway.
const ROW_LOCK_DRIVERS = ['postgres', 'mysql', 'mariadb'];

/**
 * @description
 * One ordered banner list per channel, and the request-time resolution of the
 * banner to show. No cache, no scheduler: schedules are evaluated per request.
 *
 * @category Services
 */
@Injectable()
export class BannerConfigurationService {
    /** @internal */
    constructor(
        private connection: TransactionalConnection,
        private eventBus: EventBus,
        private bannerService: BannerService,
    ) {}

    /** Admin read: the channel's configuration with computed status per item, or null if none saved. */
    async findByChannel(
        ctx: RequestContext,
        channelId: ID,
        now = new Date(),
    ): Promise<BannerConfigurationView | null> {
        const config = await this.load(ctx, channelId);
        if (!config) return null;
        // `Banner.sections` is not eager: load and translate it the way the banner queries do.
        for (const item of config.items) {
            item.banner = (await this.bannerService.findOne(ctx, item.banner.id, SECTION_RELATIONS, false))!;
        }
        return this.toView(config, now);
    }

    /** Replaces the channel's ordered item list (creating the configuration if needed). */
    async save(ctx: RequestContext, input: SaveBannerConfigurationInput): Promise<BannerConfigurationView> {
        return this.connection.withTransaction(ctx, tx => this.replace(tx, input));
    }

    private async replace(ctx: RequestContext, input: SaveBannerConfigurationInput) {
        validateBannerItems(input.items);
        const channel = await this.connection.getRepository(ctx, Channel).findOne({
            where: { id: input.channelId },
        });
        if (!channel) throw new UserInputError(`Channel ${input.channelId} does not exist`);

        const banners = await Promise.all(
            input.items.map(async i => {
                const banner = await this.connection.getRepository(ctx, Banner).findOne({
                    where: { id: i.bannerId },
                });
                if (!banner) throw new UserInputError(`Banner ${i.bannerId} does not exist`);
                return banner;
            }),
        );

        const repo = this.connection.getRepository(ctx, BannerConfiguration);
        // Lock the parent row so concurrent saves of one channel replace, not merge (READ COMMITTED).
        const lock = ROW_LOCK_DRIVERS.includes(this.connection.rawConnection.options.type)
            ? ({ mode: 'pessimistic_write' } as const)
            : undefined;
        let config = await repo.findOne({ where: { channelId: input.channelId }, lock });
        const isNew = !config;
        if (!config) config = await repo.save(new BannerConfiguration({ channel }));

        const itemRepo = this.connection.getRepository(ctx, BannerConfigurationItem);
        await itemRepo.delete({ configuration: { id: config.id } });
        await itemRepo.save(
            input.items.map(
                (i, position) =>
                    new BannerConfigurationItem({
                        configuration: config!,
                        banner: banners[position],
                        position,
                        startsAt: i.startsAt ?? null,
                        endsAt: i.endsAt ?? null,
                    }),
            ),
        );
        this.eventBus.publish(
            new BannerConfigurationEvent(ctx, config.id, input.channelId, isNew ? 'created' : 'updated'),
        );
        return (await this.findByChannel(ctx, input.channelId))!;
    }

    /** The banner to show on `ctx.channelId` right now (UTC), or null when nothing applies. */
    async findActiveBanner(
        ctx: RequestContext,
        relations?: RelationPaths<Banner>,
        now = new Date(),
    ): Promise<Banner | null> {
        const config = await this.load(ctx, ctx.channelId);
        if (!config) return null;
        const { active } = resolveItems(config.items, now);
        if (!active) return null;
        const base = [
            'sections',
            'sections.translations',
            'sections.product',
            'sections.collection',
        ] as RelationPaths<Banner>;
        return this.bannerService.findOne(ctx, active.banner.id, relations ? relations.concat(base) : base);
    }

    private load(ctx: RequestContext, channelId: ID) {
        return this.connection
            .getRepository(ctx, BannerConfiguration)
            .findOne({ where: { channelId }, relations: RELATIONS });
    }

    private toView(config: BannerConfiguration, now: Date): BannerConfigurationView {
        const { active, statuses } = resolveItems(config.items, now);
        const items = [...config.items]
            .sort((a, b) => a.position - b.position || Number(a.id) - Number(b.id))
            .map(i => Object.assign(i, { status: statuses.get(i.id)! }));
        return Object.assign(config, { items, activeItemId: active?.id ?? null });
    }
}
