import { DeepPartial } from '@vendure/common/lib/shared-types';
import { Channel, EntityId, ID, VendureEntity } from '@vendure/core';
import { Entity, Index, ManyToOne, OneToMany } from 'typeorm';
import { BannerConfigurationItem } from './banner-configuration-item.entity';

/**
 * @description
 * The ordered list of banners for one channel. There is at most one per
 * channel (unique index on the channel). Deliberately not `ChannelAware`,
 * see docs/banner-configuration-channels.md.
 *
 * @category Entities
 */
@Entity()
export class BannerConfiguration extends VendureEntity {
    constructor(input?: DeepPartial<BannerConfiguration>) {
        super(input);
    }

    @Index({ unique: true })
    @ManyToOne(() => Channel, { onDelete: 'CASCADE', nullable: false })
    channel: Channel;

    @EntityId()
    channelId: ID;

    @OneToMany(() => BannerConfigurationItem, item => item.configuration, { cascade: true })
    items: BannerConfigurationItem[];
}
