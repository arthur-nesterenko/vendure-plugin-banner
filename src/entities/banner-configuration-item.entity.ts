import { DeepPartial } from '@vendure/common/lib/shared-types';
import { VendureEntity } from '@vendure/core';
import { Column, Entity, ManyToOne } from 'typeorm';
import { Banner } from './banner.entity';
import { BannerConfiguration } from './banner-configuration.entity';

/**
 * @description
 * An ordered reference from a {@link BannerConfiguration} to a {@link Banner}.
 *
 * @category Entities
 */
@Entity()
export class BannerConfigurationItem extends VendureEntity {
    constructor(input?: DeepPartial<BannerConfigurationItem>) {
        super(input);
    }

    @ManyToOne(() => BannerConfiguration, c => c.items, { onDelete: 'CASCADE' })
    configuration: BannerConfiguration;

    @ManyToOne(() => Banner, { onDelete: 'CASCADE', eager: false })
    banner: Banner;

    @Column({ type: 'int', default: 0 })
    position: number;

    @Column({ default: true })
    enabled: boolean;

    @Column({ type: Date, nullable: true })
    startsAt: Date | null;

    @Column({ type: Date, nullable: true })
    endsAt: Date | null;
}
