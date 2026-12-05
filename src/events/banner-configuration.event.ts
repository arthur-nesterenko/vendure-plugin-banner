import { ID, RequestContext, VendureEvent } from '@vendure/core';

/** @category Events */
export type BannerConfigurationEventType = 'created' | 'updated';

/**
 * @description
 * Published when a channel's banner configuration is saved for the first
 * time (`created`) or changed afterwards (`updated`).
 *
 * @category Events
 */
export class BannerConfigurationEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public configurationId: ID,
        public channelId: ID,
        public type: BannerConfigurationEventType,
    ) {
        super();
    }
}
