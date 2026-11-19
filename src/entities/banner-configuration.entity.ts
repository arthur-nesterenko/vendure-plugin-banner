import { DeepPartial } from '@vendure/common/lib/shared-types';
import { Channel, VendureEntity } from '@vendure/core';
import { Column, Entity, JoinTable, ManyToMany, OneToMany } from 'typeorm';
import { BannerConfigurationItem } from './banner-configuration-item.entity';

/**
 * @description
 * Decides which {@link Banner} the storefront shows. Applies either to
 * explicit `channels` or, when `allChannels` is true, to every channel
 * (acting as the global fallback). Deliberately not `ChannelAware`, see
 * docs/banner-configuration-channels.md.
 *
 * @category Entities
 */
@Entity()
export class BannerConfiguration extends VendureEntity {
    constructor(input?: DeepPartial<BannerConfiguration>) {
        super(input);
    }

    @Column()
    name: string;

    @Column({ default: true })
    enabled: boolean;

    @Column({ default: false })
    allChannels: boolean;

    /** Higher wins among configs of the same specificity. */
    @Column({ type: 'int', default: 0 })
    priority: number;

    @Column({ type: Date, nullable: true })
    startsAt: Date | null;

    @Column({ type: Date, nullable: true })
    endsAt: Date | null;

    @ManyToMany(() => Channel)
    @JoinTable()
    channels: Channel[];

    @OneToMany(() => BannerConfigurationItem, item => item.configuration, { cascade: true })
    items: BannerConfigurationItem[];
}
