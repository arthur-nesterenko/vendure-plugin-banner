import { Injectable } from '@nestjs/common';
import {
    assertFound,
    Channel,
    EventBus,
    ID,
    ListQueryBuilder,
    PaginatedList,
    RelationPaths,
    RequestContext,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { In } from 'typeorm';
import { Banner } from '../entities/banner.entity';
import { BannerConfiguration } from '../entities/banner-configuration.entity';
import { BannerConfigurationItem } from '../entities/banner-configuration-item.entity';
import { BannerConfigurationEvent } from '../events/banner-configuration.event';
import { BannerService } from './banner.service';
import { resolveActiveItem, validateBannerConfiguration } from './banner-resolution';

export interface BannerConfigurationItemInput {
    bannerId: ID;
    position?: number | null;
    enabled?: boolean | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
}

export interface BannerConfigurationInput {
    name: string;
    enabled?: boolean | null;
    allChannels?: boolean | null;
    channelIds?: ID[] | null;
    priority?: number | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    items?: BannerConfigurationItemInput[] | null;
}

const RELATIONS = ['channels', 'items', 'items.banner'];

/**
 * @description
 * Manages {@link BannerConfiguration}s and resolves the active banner for a
 * request. Resolution is evaluated per request against the database: no cache,
 * no scheduler.
 *
 * @category Services
 */
@Injectable()
export class BannerConfigurationService {
    /** @internal */
    constructor(
        private connection: TransactionalConnection,
        private listQueryBuilder: ListQueryBuilder,
        private eventBus: EventBus,
        private bannerService: BannerService,
    ) {}

    async findAll(ctx: RequestContext, options?: any): Promise<PaginatedList<BannerConfiguration>> {
        const [items, totalItems] = await this.listQueryBuilder
            .build<BannerConfiguration>(BannerConfiguration, options || undefined, {
                ctx,
                relations: RELATIONS,
            })
            .getManyAndCount();
        return { items: items.map(sortItems), totalItems };
    }

    async findOne(ctx: RequestContext, id: ID): Promise<BannerConfiguration | null> {
        const config = await this.connection
            .getRepository(ctx, BannerConfiguration)
            .findOne({ where: { id }, relations: RELATIONS });
        return config ? sortItems(config) : null;
    }

    async create(ctx: RequestContext, input: BannerConfigurationInput): Promise<BannerConfiguration> {
        const channelIds = input.channelIds ?? [];
        const allChannels = input.allChannels ?? false;
        validateBannerConfiguration({
            allChannels,
            channelIds,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            items: input.items ?? [],
        });
        const config = new BannerConfiguration({
            name: input.name,
            enabled: input.enabled ?? true,
            allChannels,
            priority: input.priority ?? 0,
            startsAt: input.startsAt ?? null,
            endsAt: input.endsAt ?? null,
        });
        config.channels = await this.loadChannels(ctx, channelIds);
        config.items = await this.buildItems(ctx, input.items ?? []);
        const saved = await this.connection.getRepository(ctx, BannerConfiguration).save(config);
        this.eventBus.publish(new BannerConfigurationEvent(ctx, saved.id, 'created'));
        return assertFound(this.findOne(ctx, saved.id));
    }

    /** Omitted fields are kept. When `items` or `channelIds` is given, it replaces the existing list. */
    async update(
        ctx: RequestContext,
        id: ID,
        input: Partial<BannerConfigurationInput>,
    ): Promise<BannerConfiguration> {
        const existing = await this.connection.getEntityOrThrow(ctx, BannerConfiguration, id, {
            relations: RELATIONS,
        });
        const allChannels = input.allChannels ?? existing.allChannels;
        const channelIds = input.channelIds ?? (allChannels ? [] : existing.channels.map(c => c.id));
        const startsAt = input.startsAt !== undefined ? input.startsAt : existing.startsAt;
        const endsAt = input.endsAt !== undefined ? input.endsAt : existing.endsAt;
        validateBannerConfiguration({ allChannels, channelIds, startsAt, endsAt, items: input.items ?? [] });

        const repo = this.connection.getRepository(ctx, BannerConfiguration);
        existing.name = input.name ?? existing.name;
        existing.enabled = input.enabled ?? existing.enabled;
        existing.priority = input.priority ?? existing.priority;
        existing.allChannels = allChannels;
        existing.startsAt = startsAt ?? null;
        existing.endsAt = endsAt ?? null;
        existing.channels = await this.loadChannels(ctx, channelIds);
        if (input.items) {
            await this.connection
                .getRepository(ctx, BannerConfigurationItem)
                .delete({ configuration: { id } });
            existing.items = await this.buildItems(ctx, input.items);
        }
        await repo.save(existing);
        this.eventBus.publish(new BannerConfigurationEvent(ctx, id, 'updated'));
        return assertFound(this.findOne(ctx, id));
    }

    async delete(ctx: RequestContext, id: ID): Promise<boolean> {
        const result = await this.connection.getRepository(ctx, BannerConfiguration).delete(id);
        const deleted = !!result.affected;
        if (deleted) this.eventBus.publish(new BannerConfigurationEvent(ctx, id, 'deleted'));
        return deleted;
    }

    /**
     * Resolves the banner to show for `ctx.channelId` right now (UTC), or null.
     */
    async findActiveBanner(
        ctx: RequestContext,
        relations?: RelationPaths<Banner>,
        now = new Date(),
    ): Promise<Banner | null> {
        const configs = await this.connection.getRepository(ctx, BannerConfiguration).find({
            where: [
                { enabled: true, allChannels: true },
                { enabled: true, channels: { id: ctx.channelId } },
            ],
            relations: RELATIONS,
        });
        const item = resolveActiveItem(
            configs.map(c => ({ ...c, channelIds: c.channels.map(ch => ch.id) })),
            ctx.channelId,
            now,
        );
        if (!item) return null;
        const base = ['sections', 'sections.translations'] as RelationPaths<Banner>;
        return this.bannerService.findOne(ctx, item.banner.id, relations ? relations.concat(base) : base);
    }

    private async loadChannels(ctx: RequestContext, ids: ID[]): Promise<Channel[]> {
        if (!ids.length) return [];
        const channels = await this.connection.getRepository(ctx, Channel).find({ where: { id: In(ids) } });
        if (channels.length !== new Set(ids.map(String)).size) {
            throw new UserInputError('One or more channelIds do not exist');
        }
        return channels;
    }

    private async buildItems(ctx: RequestContext, inputs: BannerConfigurationItemInput[]) {
        return Promise.all(
            inputs.map(async (i, index) => {
                const banner = await this.connection.getEntityOrThrow(ctx, Banner, i.bannerId);
                return new BannerConfigurationItem({
                    banner,
                    position: i.position ?? index,
                    enabled: i.enabled ?? true,
                    startsAt: i.startsAt ?? null,
                    endsAt: i.endsAt ?? null,
                });
            }),
        );
    }
}

function sortItems(config: BannerConfiguration): BannerConfiguration {
    config.items = [...(config.items ?? [])].sort(
        (a, b) => a.position - b.position || Number(a.id) - Number(b.id),
    );
    return config;
}
