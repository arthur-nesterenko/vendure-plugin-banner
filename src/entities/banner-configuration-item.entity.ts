import { DeepPartial } from '@vendure/common/lib/shared-types';
import { VendureEntity } from '@vendure/core';
import { Column, Entity, ManyToOne } from 'typeorm';
import { Banner } from './banner.entity';
import { BannerConfiguration } from './banner-configuration.entity';

/**
 * @description
 * A banner placed in a {@link BannerConfiguration}. `position` is the order
 * (lowest first). `startsAt` / `endsAt` optionally time-box the banner, in
 * which case it overrides the order while its window is open.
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

    @ManyToOne(() => Banner, { onDelete: 'CASCADE' })
    banner: Banner;

    @Column({ type: 'int', default: 0 })
    position: number;

    @Column({ type: Date, nullable: true })
    startsAt: Date | null;

    @Column({ type: Date, nullable: true })
    endsAt: Date | null;
}
